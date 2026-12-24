'use server'

import { headers } from 'next/headers'
import type { FormState } from '@/components/ui/form/types'
import { rateLimitCaller, rateLimiters } from '@/lib/utils/rate-limit'
import { fetchWithTimeout } from '@/utils/fetch'
import { emailSchema } from '@/utils/validation'
import { validateFormWithTurnstile } from './turnstile'

export interface MailchimpConfig {
  apiKey: string
  serverPrefix: string
  audienceId: string
}

export interface ContactData {
  name: string
  email: string
  subject: string
  message: string
}

export interface SubscriptionData {
  email: string
  firstName?: string
  lastName?: string
}

interface MailchimpErrorResponse {
  type: string
  title: string
  detail: string
  instance?: string
}

function getMailchimpConfig(): MailchimpConfig {
  const apiKey = process.env.MAILCHIMP_API_KEY
  const serverPrefix = process.env.MAILCHIMP_SERVER_PREFIX
  const audienceId = process.env.MAILCHIMP_AUDIENCE_ID

  if (!(apiKey && serverPrefix && audienceId)) {
    throw new Error(
      'Missing Mailchimp configuration. Please check your environment variables.'
    )
  }

  return { apiKey, serverPrefix, audienceId }
}

async function makeMailchimpRequest(
  endpoint: string,
  options: RequestInit
): Promise<Response> {
  const { apiKey, serverPrefix } = getMailchimpConfig()

  const url = `https://${serverPrefix}.api.mailchimp.com/3.0${endpoint}`
  const auth = Buffer.from(`anystring:${apiKey}`, 'utf8').toString('base64')

  return fetchWithTimeout(url, {
    ...options,
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
    timeout: 10000,
  })
}

async function addMember(
  audienceId: string,
  { email, firstName = '', lastName = '' }: SubscriptionData,
  tag: string
) {
  return makeMailchimpRequest(`/lists/${audienceId}/members`, {
    method: 'POST',
    body: JSON.stringify({
      email_address: email,
      status: 'subscribed',
      merge_fields: { FNAME: firstName, LNAME: lastName },
      tags: [tag],
    }),
  })
}

async function reasonOf(response: Response, fallback: string) {
  const { detail } = (await response.json()) as MailchimpErrorResponse
  return detail || fallback
}

type MailchimpResult = { success: boolean; error?: string }

export async function addContactToMailchimp({
  name,
  email,
  subject,
  message,
}: ContactData): Promise<MailchimpResult> {
  try {
    const { audienceId } = getMailchimpConfig()
    const [firstName = '', ...rest] = name.trim().split(' ')
    const member = { email, firstName, lastName: rest.join(' ') }

    const response = await addMember(audienceId, member, 'contact-form')
    if (!response.ok) {
      const error = await reasonOf(response, 'Failed to add contact')
      return { success: false, error }
    }

    const { id } = (await response.json()) as { id: string }
    const note = `Contact form submission - Subject: ${subject}\n\nMessage: ${message}`
    await makeMailchimpRequest(`/lists/${audienceId}/members/${id}/notes`, {
      method: 'POST',
      body: JSON.stringify({ note }),
    })
    return { success: true }
  } catch (error) {
    console.error('Mailchimp contact error:', error)
    return { success: false, error: 'Network error occurred' }
  }
}

async function addSubscriberToMailchimp(
  subscriber: SubscriptionData
): Promise<MailchimpResult> {
  try {
    const { audienceId } = getMailchimpConfig()
    const response = await addMember(audienceId, subscriber, 'newsletter')
    if (response.ok) return { success: true }

    const error = await reasonOf(response, 'Failed to subscribe')
    console.error('Mailchimp subscription error:', error)
    return { success: false, error }
  } catch (error) {
    console.error('Mailchimp subscription error:', error)
    return { success: false, error: 'Network error occurred' }
  }
}

async function refusalOf(action: string): Promise<FormState | null> {
  const caller = await headers()
  if (rateLimitCaller(action, caller, rateLimiters.standard).success) {
    return null
  }
  return { status: 429, message: 'rate_limit_exceeded_' }
}

const textOf = (formData: FormData, field: string) =>
  formData.get(field)?.toString() || ''

async function findMistakes(
  formData: FormData,
  required: { email: string } & Record<string, string>
): Promise<FormState | null> {
  const { errors } = await validateFormWithTurnstile(formData)
  const turnstile = errors.at(-1)
  const missing = Object.keys(required).filter(
    (field) => !required[field]?.trim()
  )
  const { email } = required
  const isBadEmail = email && !emailSchema.safeParse(email).success

  const fieldErrors: Record<string, string> = {
    ...(turnstile && { turnstile }),
    ...Object.fromEntries(
      missing.map((field) => [field, `${field}_required_`])
    ),
    ...(isBadEmail && { email: 'invalid_email_format_' }),
  }
  if (Object.keys(fieldErrors).length === 0) return null

  return { status: 400, message: 'invalid_input_', fieldErrors }
}

export async function mailchimpContactAction(
  _initialState: FormState,
  formData: FormData
): Promise<FormState> {
  const refusal = await refusalOf('mailchimp-contact')
  if (refusal) return refusal

  const contact = {
    name: textOf(formData, 'name'),
    email: textOf(formData, 'email'),
    subject: textOf(formData, 'subject'),
    message: textOf(formData, 'message'),
  }
  const mistakes = await findMistakes(formData, contact)
  if (mistakes) return mistakes

  const { success } = await addContactToMailchimp(contact)
  if (success) return { status: 200, message: 'message_sent_' }

  return {
    status: 500,
    message: 'submission_failed_',
    fieldErrors: { submit: 'submission_failed_' },
  }
}

const isAlreadyMember = (error: string) =>
  error.includes('already') || error.includes('Member Exists')

const isRefusedEmail = (error: string) =>
  error.includes('fake') || error.includes('invalid')

export async function mailchimpSubscriptionAction(
  _initialState: FormState,
  formData: FormData
): Promise<FormState> {
  const refusal = await refusalOf('mailchimp-subscribe')
  if (refusal) return refusal

  const email = textOf(formData, 'email')
  const mistakes = await findMistakes(formData, { email })
  if (mistakes) return mistakes

  const { success, error = '' } = await addSubscriberToMailchimp({
    email,
    firstName: textOf(formData, 'firstName'),
    lastName: textOf(formData, 'lastName'),
  })
  if (success) return { status: 200, message: 'subscription_successful_' }
  if (isAlreadyMember(error)) {
    return { status: 200, message: 'already_subscribed_' }
  }

  console.error('Mailchimp subscription failed:', error)
  return {
    status: 500,
    message: isRefusedEmail(error) ? 'invalid_email_' : 'subscription_failed_',
  }
}

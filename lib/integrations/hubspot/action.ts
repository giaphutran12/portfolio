'use server'

import { headers } from 'next/headers'
import { z } from 'zod'

import { rateLimitCaller, rateLimiters } from '@/lib/utils/rate-limit'
import { fetchWithTimeout } from '@/utils/fetch'
import { emailSchema, fieldErrorsOf } from '@/utils/validation'

const hubspotNewsletterSchema = z.object({
  email: emailSchema,
  formId: z.string().min(1, { error: 'Form ID is required' }),
})

async function submitEmail(formId: string, email: string) {
  const portalId = process.env.NEXT_PUBLIC_HUBSPOT_PORTAL_ID
  const response = await fetchWithTimeout(
    `https://api.hsforms.com/submissions/v3/integration/submit/${portalId}/${formId}`,
    {
      method: 'POST',
      body: JSON.stringify({ fields: [{ name: 'email', value: email }] }),
      headers: { 'Content-Type': 'application/json' },
      timeout: 8000,
    }
  )

  if (!response.ok) {
    throw new Error(`Failed to submit to hubspot: ${response.status}`)
  }
}

export async function HubspotNewsletterAction(_: unknown, formData: FormData) {
  const caller = await headers()
  if (!rateLimitCaller('hubspot', caller, rateLimiters.standard).success) {
    return {
      status: 429,
      message: 'Too many requests. Please try again later.',
    }
  }

  const { data, error } = hubspotNewsletterSchema.safeParse({
    email: formData.get('email'),
    formId: formData.get('formId'),
  })
  if (error) {
    return {
      status: 400,
      message: 'Invalid input',
      fieldErrors: fieldErrorsOf(error),
    }
  }

  try {
    await submitEmail(data.formId, data.email)
    return { status: 200, message: 'submitted to Hubspot successfully' }
  } catch (error) {
    console.error(`Error submitting to hubspot form: ${data.formId}`, error)
    return { status: 500, message: 'Failed to submit to hubspot' }
  }
}

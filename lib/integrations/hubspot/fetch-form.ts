import type { Client } from '@hubspot/api-client'
import { fetchWithTimeout } from '@/utils/fetch'

type HubspotFormResponse = Awaited<
  ReturnType<Client['marketing']['forms']['formsApi']['getById']>
>

interface HubSpotFormField {
  name: string
  label: string
  placeholder?: string
  required: boolean
  fieldType: string
  hidden?: boolean
  helpText?: string
  options?: Array<{ label: string; value: string }>
}

interface HubSpotLegalConsentOption {
  subscriptionTypeId: string
  label: string
}

interface HubSpotLegalConsentOptions {
  communicationsCheckboxes?: HubSpotLegalConsentOption[]
  privacyText?: string
  consentToProcessText?: string
}

export interface HubSpotParsedForm {
  portalId: string | undefined
  id: string | null
  inputs: Array<{
    name: string
    label: string
    placeholder: string
    required: boolean
    hubspotType: string
    type: string
    hidden: boolean | undefined
    helpText: string
    options: string[]
  }>
  submitButton: {
    text: string
  }
  legalConsent: {
    required: boolean
    subscriptionTypeId?: string
    label?: string
    disclaimer?: string[]
  }
  actions: {
    redirect: boolean
    redirectValue: string | null
  }
}

export interface HubSpotFormResult {
  form?: HubSpotParsedForm
  error?: string
}

const withoutTags = (html: string) => html.replace(/<[^>]*>/g, '')

const isPlainText = (type: string) => type === 'phone' || type === 'email'

const inputOf = (field: HubSpotFormField) => ({
  name: field.name || '',
  label: field.label || '',
  placeholder: field.placeholder || 'placeHolder',
  required: field.required,
  hubspotType: isPlainText(field.fieldType)
    ? 'single_line_text'
    : field.fieldType,
  type: field.fieldType || '',
  hidden: field.hidden,
  helpText: field.helpText || '',
  options: field.options?.map((option) => option.label) ?? [],
})

function legalConsentOf(options: HubSpotLegalConsentOptions | undefined) {
  const checkbox = options?.communicationsCheckboxes?.[0]
  if (!checkbox) return { required: false }

  return {
    required: true,
    subscriptionTypeId: checkbox.subscriptionTypeId,
    label: withoutTags(checkbox.label),
    disclaimer: [
      withoutTags(options.privacyText || ''),
      withoutTags(options.consentToProcessText || ''),
    ],
  }
}

function parseForm(id: string, form: HubspotFormResponse): HubSpotParsedForm {
  const { type, value } = form.configuration.postSubmitAction

  return {
    portalId: process.env.NEXT_PUBLIC_HUBSPOT_PORTAL_ID,
    id,
    inputs: form.fieldGroups.map(({ fields }) =>
      inputOf(fields[0] as HubSpotFormField)
    ),
    submitButton: { text: form.displayOptions.submitButtonText || 'LFG' },
    legalConsent: legalConsentOf(
      form.legalConsentOptions as HubSpotLegalConsentOptions
    ),
    actions: { redirect: type === 'redirect_url', redirectValue: value },
  }
}

async function fetchForm(id: string | null | undefined) {
  if (!id) {
    throw new Error(
      'HubSpot form ID is not configured. Set NEXT_HUBSPOT_FORM_ID in your environment variables.'
    )
  }

  const response = await fetchWithTimeout(
    `https://api.hubapi.com/marketing/v3/forms/${id}`,
    {
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${process.env.HUBSPOT_ACCESS_TOKEN}`,
      },
      timeout: 8000,
    }
  )
  if (!response.ok) {
    throw new Error(`Failed to fetch form data: ${response.status}`)
  }
  return parseForm(id, (await response.json()) as HubspotFormResponse)
}

type GetFormSuccess = { form: HubSpotParsedForm; error?: never }
type GetFormError = { form?: never; error: string }
type GetFormResult = GetFormSuccess | GetFormError

export async function getForm(
  formId: string | null | undefined = null,
  handler?: (result: GetFormSuccess) => Promise<void>
): Promise<GetFormResult> {
  try {
    const result: GetFormSuccess = { form: await fetchForm(formId) }
    await handler?.(result)
    return result
  } catch (error) {
    return { error: error instanceof Error ? error.message : 'Unknown error' }
  }
}

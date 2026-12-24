import { fetchWithTimeout } from '@/utils/fetch'

export interface TurnstileValidationResult {
  isValid: boolean
  errors: string[]
}

const accept = (): TurnstileValidationResult => ({ isValid: true, errors: [] })

const refuse = (error: string): TurnstileValidationResult => ({
  isValid: false,
  errors: [error],
})

function judgeWithoutSecret() {
  if (process.env.NODE_ENV === 'production') {
    console.error(
      'CLOUDFLARE_TURNSTILE_SECRET_KEY not configured in production'
    )
    return refuse('security_configuration_error_')
  }

  console.warn(
    'CLOUDFLARE_TURNSTILE_SECRET_KEY not found - skipping in development'
  )
  return accept()
}

const askCloudflare = (secret: string, token: string) =>
  fetchWithTimeout(
    'https://challenges.cloudflare.com/turnstile/v0/siteverify',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token }),
      timeout: 5000,
    }
  )

export async function validateTurnstile(
  token: string
): Promise<TurnstileValidationResult> {
  if (!token) return refuse('security_verification_required_')

  const secret = process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY
  if (!secret) return judgeWithoutSecret()

  try {
    const response = await askCloudflare(secret, token)
    if (!response.ok) return refuse('security_verification_failed_')

    const { success } = (await response.json()) as { success: boolean }
    return success ? accept() : refuse('access_denied_')
  } catch (error) {
    console.error('Turnstile validation error:', error)
    return refuse('connection_error_')
  }
}

function isTurnstileOff() {
  const siteKey = process.env.NEXT_PUBLIC_CLOUDFLARE_TURNSTILE_SITE_KEY
  return (
    process.env.NODE_ENV === 'development' ||
    !siteKey ||
    siteKey.includes('localhost')
  )
}

export async function validateFormWithTurnstile(
  formData: FormData
): Promise<TurnstileValidationResult> {
  if (isTurnstileOff()) {
    console.log('🔧 Development mode: Skipping Turnstile validation')
    return accept()
  }

  return validateTurnstile(
    formData.get('cf-turnstile-response')?.toString() || ''
  )
}

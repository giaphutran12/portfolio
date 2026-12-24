'use server'

import { cookies, headers } from 'next/headers'
import { z } from 'zod'
import type { FormState } from '@/components/ui/form/types'
import { rateLimitCaller, rateLimiters } from '@/lib/utils/rate-limit'
import { emailSchema, fieldErrorsOf } from '@/utils/validation'
import { shopifyFetch } from '../index'
import {
  customerAccessTokenCreateMutation,
  customerAccessTokenDeleteMutation,
  customerCreateMutation,
} from '../mutations/customer'
import { getCustomerQuery } from '../queries/customer'

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, { error: 'Password is required' }),
})

const createCustomerSchema = z.object({
  firstName: z.string().min(1, { error: 'First name is required' }),
  lastName: z.string().min(1, { error: 'Last name is required' }),
  email: emailSchema,
  password: z
    .string()
    .min(8, { error: 'Password must be at least 8 characters' }),
})

type CustomerErrors = Array<{ message: string }>

interface AccessToken {
  accessToken: string
  expiresAt: string
}

const UNEXPECTED: FormState = {
  status: 500,
  message: 'An unexpected error occurred. Please try again.',
}

const tooMany = (attempts: string, seconds: number): FormState => ({
  status: 429,
  message: `Too many ${attempts} attempts. Please try again in ${seconds} seconds.`,
})

const invalid = (error: z.ZodError): FormState => ({
  status: 400,
  message: 'Invalid input',
  fieldErrors: fieldErrorsOf(error),
})

const rejected = ([error]: CustomerErrors): FormState => ({
  status: 400,
  message: error?.message ?? 'Unknown error',
})

const readAccessToken = async () =>
  (await cookies()).get('customerAccessToken')?.value

async function rememberCustomer({ accessToken, expiresAt }: AccessToken) {
  const jar = await cookies()
  jar.set('customerAccessToken', accessToken, {
    expires: new Date(expiresAt),
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
  })
}

async function requestAccessToken(input: z.infer<typeof loginSchema>) {
  const { body } = await shopifyFetch<{
    customerAccessTokenCreate: {
      customerAccessToken: AccessToken | null
      customerUserErrors: CustomerErrors
    }
  }>({
    query: customerAccessTokenCreateMutation,
    variables: { input },
    cache: 'no-store',
  })
  return body.data.customerAccessTokenCreate
}

async function requestCustomer(input: z.infer<typeof createCustomerSchema>) {
  const { body } = await shopifyFetch<{
    customerCreate: { customer: unknown; customerUserErrors: CustomerErrors }
  }>({
    query: customerCreateMutation,
    variables: { input },
    cache: 'no-store',
  })
  return body.data.customerCreate
}

export async function LoginCustomerAction(
  _prevState: FormState | null,
  formData: FormData
): Promise<FormState> {
  const caller = await headers()
  const limit = rateLimitCaller('login', caller, rateLimiters.strict)
  if (!limit.success) return tooMany('login', limit.resetIn)

  const { data, error } = loginSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  })
  if (error) return invalid(error)

  try {
    const { customerAccessToken, customerUserErrors } =
      await requestAccessToken(data)
    if (customerUserErrors.length) return rejected(customerUserErrors)

    if (customerAccessToken) await rememberCustomer(customerAccessToken)
    return { status: 200, message: 'Login successful' }
  } catch {
    return UNEXPECTED
  }
}

async function revokeAccessToken(customerAccessToken: string) {
  try {
    await shopifyFetch({
      query: customerAccessTokenDeleteMutation,
      variables: { customerAccessToken },
      cache: 'no-store',
    })
  } catch (error) {
    console.error('Error during logout:', error)
  }
}

export async function LogoutCustomerAction(
  _prevState: FormState | null,
  _formData: FormData
): Promise<FormState> {
  const customerAccessToken = await readAccessToken()
  if (customerAccessToken) {
    await revokeAccessToken(customerAccessToken)
    const jar = await cookies()
    jar.delete('customerAccessToken')
  }

  return { status: 200, message: 'Logged out successfully' }
}

export async function CreateCustomerAction(
  _prevState: FormState | null,
  formData: FormData
): Promise<FormState> {
  const caller = await headers()
  const limit = rateLimitCaller('register', caller, rateLimiters.standard)
  if (!limit.success) return tooMany('registration', limit.resetIn)

  const { data, error } = createCustomerSchema.safeParse({
    firstName: formData.get('firstName'),
    lastName: formData.get('lastName'),
    email: formData.get('email'),
    password: formData.get('password'),
  })
  if (error) return invalid(error)

  try {
    const { customer, customerUserErrors } = await requestCustomer(data)
    if (customerUserErrors.length) return rejected(customerUserErrors)

    return {
      status: 200,
      message: 'Account created successfully',
      data: customer,
    }
  } catch {
    return UNEXPECTED
  }
}

export async function getCustomer(): Promise<unknown> {
  const customerAccessToken = await readAccessToken()
  if (!customerAccessToken) return null

  try {
    const { body } = await shopifyFetch<{ customer: unknown }>({
      query: getCustomerQuery,
      variables: { customerAccessToken },
      cache: 'no-store',
    })
    return body.data.customer
  } catch (error) {
    console.error('Error fetching customer data:', error)
    return null
  }
}

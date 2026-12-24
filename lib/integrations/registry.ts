import type { z } from 'zod'
import {
  analyticsEnvSchema,
  hubspotEnvSchema,
  mailchimpEnvSchema,
  sanityEnvSchema,
  shopifyEnvSchema,
  turnstileEnvSchema,
} from '@/utils/validation'

export interface IntegrationEntry {
  name: string
  envSchema: z.ZodType
  docsUrl?: string
}

export const integrations = {
  sanity: {
    name: 'Sanity',
    envSchema: sanityEnvSchema,
    docsUrl: 'https://www.sanity.io/docs',
  },
  shopify: {
    name: 'Shopify',
    envSchema: shopifyEnvSchema,
    docsUrl: 'https://shopify.dev/docs/api/storefront',
  },
  hubspot: {
    name: 'HubSpot',
    envSchema: hubspotEnvSchema,
    docsUrl: 'https://developers.hubspot.com/docs/api',
  },
  mailchimp: {
    name: 'Mailchimp',
    envSchema: mailchimpEnvSchema,
    docsUrl: 'https://mailchimp.com/developer/',
  },
  turnstile: {
    name: 'Turnstile',
    envSchema: turnstileEnvSchema,
    docsUrl: 'https://developers.cloudflare.com/turnstile/',
  },
  analytics: {
    name: 'Analytics',
    envSchema: analyticsEnvSchema,
    docsUrl: 'https://developers.google.com/analytics',
  },
} as const satisfies Record<string, IntegrationEntry>

export type IntegrationId = keyof typeof integrations

export function isConfigured(id: IntegrationId): boolean {
  return integrations[id].envSchema.safeParse(process.env).success
}

export function getConfigured(): string[] {
  return Object.values(integrations)
    .filter((entry) => entry.envSchema.safeParse(process.env).success)
    .map((entry) => entry.name)
}

export function getUnconfigured(): string[] {
  return Object.values(integrations)
    .filter((entry) => !entry.envSchema.safeParse(process.env).success)
    .map((entry) => entry.name)
}

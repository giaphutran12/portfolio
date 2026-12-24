import { getConfigured, getUnconfigured, isConfigured } from './registry'

export function isSanityConfigured(): boolean {
  return isConfigured('sanity')
}

export function isShopifyConfigured(): boolean {
  return isConfigured('shopify')
}

export function isHubSpotConfigured(): boolean {
  return isConfigured('hubspot')
}

export function isMailchimpConfigured(): boolean {
  return isConfigured('mailchimp')
}

export function isAnalyticsConfigured(): boolean {
  return isConfigured('analytics')
}

export function isTurnstileConfigured(): boolean {
  return isConfigured('turnstile')
}

export function getConfiguredIntegrations(): string[] {
  return getConfigured()
}

export function getUnconfiguredIntegrations(): string[] {
  return getUnconfigured()
}

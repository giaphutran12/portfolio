type EnvMap = Record<string, string | undefined>

export const DEFAULT_KIMI_BASE_URL = 'https://api.moonshot.ai/v1'
export const DEFAULT_KIMI_MODEL = 'kimi-k2.5'

export type KimiConfig = {
  apiKey: string | undefined
  baseURL: string
  model: string
}

export function resolveKimiConfig(env: EnvMap = process.env): KimiConfig {
  return {
    apiKey: env.KIMI_API_KEY || env.MOONSHOT_API_KEY,
    baseURL:
      env.KIMI_BASE_URL || env.MOONSHOT_BASE_URL || DEFAULT_KIMI_BASE_URL,
    model: env.KIMI_MODEL || DEFAULT_KIMI_MODEL,
  }
}

import { resolveKimiConfig } from '@/lib/integrations/kimi/config'

export const OPENAI_MODEL = 'gpt-6-luna'

export type ChatProvider = {
  name: 'kimi' | 'openai'
  apiKey: string
  model: string
  baseURL?: string
}

type EnvMap = Record<string, string | undefined>

/** OpenAI answers first. Kimi is only a backup, when its key is set. */
export function resolveChatProviders(
  env: EnvMap = process.env
): ChatProvider[] {
  const providers: ChatProvider[] = []
  const kimi = resolveKimiConfig(env)

  if (env.OPENAI_API_KEY) {
    providers.push({
      name: 'openai',
      apiKey: env.OPENAI_API_KEY,
      model: OPENAI_MODEL,
    })
  }

  if (kimi.apiKey) {
    providers.push({
      name: 'kimi',
      apiKey: kimi.apiKey,
      model: kimi.model,
      baseURL: kimi.baseURL,
    })
  }

  return providers
}

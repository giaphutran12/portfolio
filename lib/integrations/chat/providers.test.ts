import { describe, expect, test } from 'bun:test'
import { OPENAI_MODEL, resolveChatProviders } from './providers'

describe('resolveChatProviders', () => {
  test('the model is the one Edward chose', () => {
    expect(OPENAI_MODEL).toBe('gpt-6-luna')
  })

  test('asks OpenAI first and keeps Kimi as a backup', () => {
    expect(
      resolveChatProviders({
        KIMI_API_KEY: 'sk-kimi',
        OPENAI_API_KEY: 'sk-openai',
      })
    ).toEqual([
      {
        name: 'openai',
        apiKey: 'sk-openai',
        model: OPENAI_MODEL,
      },
      {
        name: 'kimi',
        apiKey: 'sk-kimi',
        model: 'kimi-k2.5',
        baseURL: 'https://api.moonshot.ai/v1',
      },
    ])
  })

  test('uses OpenAI only when Kimi is missing', () => {
    expect(
      resolveChatProviders({
        OPENAI_API_KEY: 'sk-openai',
      })
    ).toEqual([
      {
        name: 'openai',
        apiKey: 'sk-openai',
        model: OPENAI_MODEL,
      },
    ])
  })

  test('returns empty array when no provider key exists', () => {
    expect(resolveChatProviders({})).toEqual([])
  })
})

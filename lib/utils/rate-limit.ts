interface RateLimitEntry {
  count: number
  resetTime: number
}

const store = new Map<string, RateLimitEntry>()

const CLEANUP_INTERVAL = 60 * 1000
let lastCleanup = Date.now()

function cleanup() {
  const now = Date.now()
  if (now - lastCleanup < CLEANUP_INTERVAL) return

  for (const [key, entry] of store.entries()) {
    if (now > entry.resetTime) {
      store.delete(key)
    }
  }
  lastCleanup = now
}

export interface RateLimitConfig {
  limit: number
  windowSeconds: number
}

export interface RateLimitResult {
  success: boolean
  limit: number
  remaining: number
  resetIn: number
}

function openWindow(
  identifier: string,
  { limit, windowSeconds }: RateLimitConfig,
  now: number
): RateLimitResult {
  store.set(identifier, { count: 1, resetTime: now + windowSeconds * 1000 })
  return {
    success: true,
    limit,
    remaining: limit - 1,
    resetIn: windowSeconds,
  }
}

export function rateLimit(
  identifier: string,
  config: RateLimitConfig
): RateLimitResult {
  cleanup()

  const now = Date.now()
  const entry = store.get(identifier)
  if (!entry || now > entry.resetTime) {
    return openWindow(identifier, config, now)
  }

  const success = entry.count < config.limit
  if (success) entry.count++
  return {
    success,
    limit: config.limit,
    remaining: Math.max(0, config.limit - entry.count),
    resetIn: Math.ceil((entry.resetTime - now) / 1000),
  }
}

export function rateLimitCaller(
  action: string,
  headers: Pick<Headers, 'get'>,
  config: RateLimitConfig
): RateLimitResult {
  const ip = headers.get('x-forwarded-for')?.split(',')[0] || 'unknown'
  return rateLimit(`${action}:${ip}`, config)
}

export function getClientIP({ headers }: Request): string {
  const forwardedFor = headers.get('x-forwarded-for')
  if (forwardedFor) return forwardedFor.split(',')[0]?.trim() || 'unknown'

  return (
    headers.get('cf-connecting-ip') || headers.get('x-real-ip') || 'unknown'
  )
}

export const rateLimiters = {
  strict: { limit: 5, windowSeconds: 60 },
  standard: { limit: 20, windowSeconds: 60 },
  relaxed: { limit: 60, windowSeconds: 60 },
} as const

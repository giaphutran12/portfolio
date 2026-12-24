import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

import {
  getClientIP,
  type RateLimitResult,
  rateLimit,
  rateLimiters,
} from '@/lib/utils/rate-limit'

const isApiRequest = ({ nextUrl }: NextRequest) =>
  nextUrl.pathname.startsWith('/api/')

const refuse = ({ resetIn, limit }: RateLimitResult) =>
  NextResponse.json(
    { error: 'Too many requests' },
    {
      status: 429,
      headers: {
        'Retry-After': String(resetIn),
        'X-RateLimit-Limit': String(limit),
        'X-RateLimit-Remaining': '0',
      },
    }
  )

export function proxy(request: NextRequest) {
  if (!isApiRequest(request)) return NextResponse.next()

  const result = rateLimit(`api:${getClientIP(request)}`, rateLimiters.relaxed)
  return result.success ? NextResponse.next() : refuse(result)
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|mp4|ico|woff|woff2|ttf|eot)$).*)',
  ],
}

import { defineLive } from 'next-sanity/live'
import { isSanityConfigured } from '@/integrations/check-integration'
import { client } from '../client'
import { privateToken, publicToken } from '../env'

const isConfigured = isSanityConfigured() && client

const liveExports = isConfigured
  ? defineLive({
      client: client!,
      browserToken: publicToken,
      serverToken: privateToken,
    })
  : null

export const sanityFetch =
  liveExports?.sanityFetch ?? (async () => ({ data: null }))

export const SanityLive = liveExports?.SanityLive ?? (() => null)

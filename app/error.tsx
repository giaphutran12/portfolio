'use client'

import { useEffect } from 'react'
import { MessagePage } from '@/components/ui/message-page'

interface ErrorPageProps {
  error: Error & { digest?: string }
  reset: () => void
}

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    console.error(`[page] render failed, digest ${error.digest ?? 'none'}`)
  }, [error])

  return (
    <MessagePage
      heading="That broke."
      text="Something on this page failed to load. Loading it again usually fixes it."
    >
      <button type="button" onClick={reset}>
        Load it again
      </button>
    </MessagePage>
  )
}

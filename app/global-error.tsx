'use client'

import '@/lib/styles/css/index.css'
import { useEffect } from 'react'
import { MessagePage } from '@/components/ui/message-page'

interface GlobalErrorProps {
  error: Error & { digest?: string }
  reset: () => void
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error(`[site] render failed, digest ${error.digest ?? 'none'}`)
  }, [error])

  return (
    <html lang="en" data-theme="dark">
      <body>
        <title>Edward Tran</title>
        <MessagePage
          heading="That broke."
          text="The site failed to load. Loading it again usually fixes it."
        >
          <button type="button" onClick={reset}>
            Load it again
          </button>
        </MessagePage>
      </body>
    </html>
  )
}

import type { Metadata } from 'next'
import { draftMode, headers } from 'next/headers'
import { type PropsWithChildren, Suspense } from 'react'

export const metadata: Metadata = {
  title: 'Sanity Studio',
  robots: {
    index: false,
    follow: false,
  },
}

export default function StudioLayout({ children }: PropsWithChildren) {
  return (
    <Suspense fallback={<p>Loading the studio</p>}>
      <StudioRequest>{children}</StudioRequest>
    </Suspense>
  )
}

async function StudioRequest({ children }: PropsWithChildren) {
  await headers()

  const { isEnabled: isDraftMode } = await draftMode()
  if (isDraftMode) {
    console.log('Disabling draft mode')
    ;(await draftMode()).disable()
  }

  return children
}

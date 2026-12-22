import type { PropsWithChildren } from 'react'

interface MessagePageProps extends PropsWithChildren {
  heading: string
  text: string
}

export function MessagePage({ heading, text, children }: MessagePageProps) {
  return (
    <main id="main-content" className="message-page">
      <h1 className="section-heading">{heading}</h1>
      <p>{text}</p>
      {children}
    </main>
  )
}

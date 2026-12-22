import type { PropsWithChildren } from 'react'
import s from './message-page.module.css'

interface MessagePageProps extends PropsWithChildren {
  heading: string
  text: string
}

export function MessagePage({ heading, text, children }: MessagePageProps) {
  return (
    <main id="main-content" className={s.page}>
      <h1 className="section-heading">{heading}</h1>
      <p className={s.text}>{text}</p>
      <div className={s.actions}>{children}</div>
    </main>
  )
}

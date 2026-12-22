import type { PropsWithChildren } from 'react'
import { GoldLines } from '@/components/effects/gold-lines'
import { Header } from '@/components/layout/header'
import { AiAssistant } from '@/components/ui/ai-assistant'
import s from './portfolio-shell.module.css'

export function PortfolioShell({ children }: PropsWithChildren) {
  return (
    <div className={s.shell}>
      <GoldLines />
      <Header />
      <main id="main-content" className={s.main}>
        {children}
      </main>
      <AiAssistant />
    </div>
  )
}

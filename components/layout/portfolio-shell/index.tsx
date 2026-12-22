import type { PropsWithChildren } from 'react'
import { Field } from '@/components/effects/field'
import { Koi } from '@/components/effects/koi'
import { Header } from '@/components/layout/header'
import { AiAssistant } from '@/components/ui/ai-assistant'
import s from './portfolio-shell.module.css'

export function PortfolioShell({ children }: PropsWithChildren) {
  return (
    <div className={s.shell}>
      <Field />
      <Header />
      <main id="main-content" className={s.main}>
        {children}
      </main>
      <Koi />
      <AiAssistant />
    </div>
  )
}

import type { PropsWithChildren } from 'react'
import { Field } from '@/components/effects/field'
import { Koi } from '@/components/effects/koi'
import { Climb } from '@/components/layout/climb'
import { Header } from '@/components/layout/header'
import { Opening } from '@/components/layout/opening'
import { PicturesAhead } from '@/components/layout/pictures-ahead'
import { SiteFooter } from '@/components/layout/site-footer'
import { AiAssistant } from '@/components/ui/ai-assistant'
import { CLIMB_START } from '@/lib/climb-start'
import s from './portfolio-shell.module.css'

export function PortfolioShell({ children }: PropsWithChildren) {
  return (
    <div className={s.shell}>
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed text, and it has to run before the first paint */}
      <script dangerouslySetInnerHTML={{ __html: CLIMB_START }} />
      <Opening />
      <Field />
      <Header />
      <main id="main-content" className={s.main}>
        {children}
      </main>
      <SiteFooter />
      <Climb />
      <Koi />
      <PicturesAhead />
      <AiAssistant />
    </div>
  )
}

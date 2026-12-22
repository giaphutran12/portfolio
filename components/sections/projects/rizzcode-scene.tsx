import cn from 'clsx'
import { DemoClip } from '@/components/ui/demo-clip'
import { mediaFor } from '@/lib/content/demos'
import { leadProject } from '@/lib/content/portfolio'
import { LeadText } from './lead-text'
import s from './scenes.module.css'

export function RizzCodeScene() {
  const project = leadProject('rizzcode')
  const media = mediaFor(project)

  return (
    <article className={cn(s.scene, s.rizzcode)} data-tone="light">
      <h2 className={s.name} aria-label={project.name}>
        <span aria-hidden="true">Rizz</span>
        <span aria-hidden="true">Code</span>
      </h2>
      <DemoClip
        className={s.wide}
        name={project.name}
        alt={media?.alt ?? project.name}
        video={media?.video}
        poster={media?.poster}
        sizes="(max-width: 1500px) 100vw, 1440px"
      />
      <LeadText project={project} media={media} />
    </article>
  )
}

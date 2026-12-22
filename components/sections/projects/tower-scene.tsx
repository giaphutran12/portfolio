import cn from 'clsx'
import { DemoClip } from '@/components/ui/demo-clip'
import { mediaFor } from '@/lib/content/demos'
import { leadProject } from '@/lib/content/portfolio'
import { LeadText } from './lead-text'
import s from './scenes.module.css'
import { TowerDrawing } from './tower-drawing'

const REPLACED = ['Linear', 'Slack', 'Email', 'Calendar'] as const

export function TowerScene() {
  const project = leadProject('tower')
  const media = mediaFor(project)

  return (
    <article className={cn(s.scene, s.tower)}>
      <h2 className={s.name}>{project.name}</h2>
      <LeadText project={project} media={media} />
      <div className={s.track}>
        <div className={s.stage}>
          <div className={s.replaced} aria-hidden="true">
            {REPLACED.map((app) => (
              <span key={app}>{app}</span>
            ))}
          </div>
          <DemoClip
            className={s.growing}
            name={project.name}
            alt={media?.alt ?? project.name}
            video={media?.video}
            poster={media?.poster}
            hasSound={media?.hasSound}
            sizes="100vw"
          >
            <TowerDrawing />
          </DemoClip>
        </div>
      </div>
    </article>
  )
}

import cn from 'clsx'
import { DemoClip } from '@/components/ui/demo-clip'
import { Emphasis } from '@/components/ui/emphasis'
import { mediaFor } from '@/lib/content/demos'
import type { Project } from '@/lib/content/portfolio'
import { ProjectLinks } from './project-links'
import s from './projects.module.css'
import { TowerDrawing } from './tower-drawing'

interface LeadProjectProps {
  project: Project
  isWide?: boolean
}

export function LeadProject({ project, isWide = false }: LeadProjectProps) {
  const media = mediaFor(project)

  return (
    <article className={cn(s.lead, isWide && s.isWide)}>
      <DemoClip
        name={project.name}
        alt={media?.alt ?? project.name}
        video={media?.video}
        poster={media?.poster}
        sizes={
          isWide
            ? '(max-width: 799px) 100vw, 1320px'
            : '(max-width: 799px) 100vw, 650px'
        }
      >
        <TowerDrawing />
      </DemoClip>
      <div className={s.leadText}>
        <div>
          <h3 className={s.leadName}>{project.name}</h3>
          {project.date && <p className={s.date}>{project.date}</p>}
        </div>
        <div className={s.leadBody}>
          <p className={s.summary}>
            <Emphasis text={project.summary} />
          </p>
          {project.details.map((detail) => (
            <p key={detail}>
              <Emphasis text={detail} />
            </p>
          ))}
          {media?.video && project.demoNote && <p>{project.demoNote}</p>}
          <ProjectLinks project={project} />
        </div>
      </div>
    </article>
  )
}

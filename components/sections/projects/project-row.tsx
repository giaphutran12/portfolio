import cn from 'clsx'
import { DemoClip } from '@/components/ui/demo-clip'
import { Emphasis } from '@/components/ui/emphasis'
import { mediaFor } from '@/lib/content/demos'
import type { Project } from '@/lib/content/portfolio'
import { ProjectLinks } from './project-links'
import s from './projects.module.css'

interface ProjectRowProps {
  project: Project
  isSmall?: boolean
}

export function ProjectRow({ project, isSmall = false }: ProjectRowProps) {
  const media = mediaFor(project)

  return (
    <article className={cn(s.row, isSmall && s.isSmall)}>
      <div className={s.rowTitle}>
        <h4 className={s.rowName}>{project.name}</h4>
        {project.date && <p className={s.date}>{project.date}</p>}
      </div>
      <div className={s.rowBody}>
        <p className={s.rowSummary}>
          <Emphasis text={project.summary} />
        </p>
        {project.details.map((detail) => (
          <p key={detail}>
            <Emphasis text={detail} />
          </p>
        ))}
        <ProjectLinks project={project} />
      </div>
      {media && (
        <DemoClip
          className={s.rowClip}
          name={project.name}
          alt={media.alt}
          video={media.video}
          poster={media.poster}
          sizes={
            isSmall
              ? '(max-width: 799px) 40vw, 220px'
              : '(max-width: 799px) 100vw, 340px'
          }
        />
      )}
    </article>
  )
}

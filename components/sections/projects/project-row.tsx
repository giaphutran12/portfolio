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
  const clip = media && (
    <DemoClip
      className={s.rowClip}
      name={project.name}
      alt={media.alt}
      video={media.video}
      poster={media.poster}
      hasSound={media.hasSound}
      pushesField={!isSmall}
      isCompact={isSmall}
      sizes={
        isSmall
          ? '(max-width: 639px) 100vw, (max-width: 1179px) 50vw, 340px'
          : '(max-width: 899px) 100vw, 800px'
      }
    />
  )

  return (
    <article className={cn(s.row, isSmall && s.isSmall)}>
      {isSmall && clip}
      <div className={s.rowWords}>
        <h3 className={s.rowName}>{project.name}</h3>
        <div className={s.rowBody}>
          <p className={s.rowSummary}>
            <Emphasis text={project.summary} />
          </p>
          {project.details.map((detail) => (
            <p key={detail}>
              <Emphasis text={detail} />
            </p>
          ))}
          {project.date && <p>{project.date}</p>}
          <ProjectLinks project={project} />
        </div>
      </div>
      {!isSmall && clip}
    </article>
  )
}

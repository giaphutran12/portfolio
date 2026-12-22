import { Emphasis } from '@/components/ui/emphasis'
import type { ProjectMedia } from '@/lib/content/demos'
import type { Project } from '@/lib/content/portfolio'
import { ProjectLinks } from './project-links'
import s from './scenes.module.css'

interface LeadTextProps {
  project: Project
  media: ProjectMedia | null
}

export function LeadText({ project, media }: LeadTextProps) {
  const isDemo = media?.video && !media.hasSound
  return (
    <div className={s.text}>
      <p className={s.summary}>
        <Emphasis text={project.summary} />
      </p>
      <div className={s.details}>
        {project.details.map((detail) => (
          <p key={detail}>
            <Emphasis text={detail} />
          </p>
        ))}
        {isDemo && project.demoNote && <p>{project.demoNote}</p>}
        {project.date && <p>{project.date}</p>}
        <ProjectLinks project={project} />
      </div>
    </div>
  )
}

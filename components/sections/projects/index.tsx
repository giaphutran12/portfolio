import {
  leadProjects,
  moreProjects,
  smallBuilds,
} from '@/lib/content/portfolio'
import { LeadProject } from './lead-project'
import { ProjectRow } from './project-row'
import s from './projects.module.css'

export function Projects() {
  return (
    <section id="projects" className={s.projects}>
      <h2 className="section-heading">Projects</h2>

      <div className={s.leads}>
        {leadProjects.map((project, index) => (
          <LeadProject
            key={project.slug}
            project={project}
            isWide={index === 0}
          />
        ))}
      </div>

      <h3 className={s.groupHeading}>More projects</h3>
      <div className={s.recent}>
        {moreProjects.map((project) => (
          <ProjectRow key={project.slug} project={project} />
        ))}
      </div>

      <h3 className={s.groupHeading}>Smaller builds</h3>
      <div className={s.small}>
        {smallBuilds.map((project) => (
          <ProjectRow key={project.slug} project={project} isSmall />
        ))}
      </div>
    </section>
  )
}

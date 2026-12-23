import { Dragon } from '@/components/sections/dragon'
import { moreProjects, smallBuilds } from '@/lib/content/portfolio'
import { AlgorithmScene } from './algorithm-scene'
import { ProjectRow } from './project-row'
import s from './projects.module.css'
import { RizzCodeScene } from './rizzcode-scene'
import { TowerScene } from './tower-scene'

export function Projects() {
  return (
    <section id="projects" className={s.projects} aria-label="Projects">
      <TowerScene />
      <RizzCodeScene />
      <AlgorithmScene />
      <Dragon />

      <div className={s.more}>
        <h2 className="section-heading">More projects</h2>
        <div className={s.rows}>
          {moreProjects.map((project) => (
            <ProjectRow key={project.slug} project={project} />
          ))}
        </div>
      </div>

      <div className={s.small} data-tone="light">
        <h2 className="section-heading">Smaller builds</h2>
        <div className={s.grid}>
          {smallBuilds.map((project) => (
            <ProjectRow key={project.slug} project={project} isSmall />
          ))}
        </div>
      </div>
    </section>
  )
}

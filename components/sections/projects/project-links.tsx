import { Link } from '@/components/ui/link'
import type { Project } from '@/lib/content/portfolio'
import s from './projects.module.css'

interface ProjectLinksProps {
  project: Project
}

export function ProjectLinks({ project }: ProjectLinksProps) {
  if (project.links.length === 0) return null

  return (
    <ul className={s.links}>
      {project.links.map((link) => (
        <li key={link.href}>
          <Link
            href={link.href}
            className={s.link}
            aria-label={
              link.label.includes(project.name)
                ? undefined
                : `${link.label}: ${project.name}`
            }
          >
            {link.label}
          </Link>
        </li>
      ))}
    </ul>
  )
}

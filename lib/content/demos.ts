import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { Project } from './portfolio'

export interface ProjectMedia {
  video?: string
  poster?: string
  alt: string
}

function isInPublic(path: string): boolean {
  return existsSync(join(process.cwd(), 'public', path))
}

export function mediaFor(
  project: Project,
  exists: (path: string) => boolean = isInPublic
): ProjectMedia | null {
  const { demo, currentPicture } = project
  const video = demo && exists(demo.video) ? demo.video : undefined
  const poster = demo && exists(demo.poster) ? demo.poster : currentPicture
  if (!(video || poster)) return null

  return {
    alt: project.pictureAlt ?? project.name,
    ...(video ? { video } : {}),
    ...(poster ? { poster } : {}),
  }
}

import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { Project } from './portfolio'

export interface ProjectMedia {
  video?: string
  poster?: string
  hasSound: boolean
  alt: string
}

/** Written by next.config.ts at build time. The live server has no public folder. */
const CLIPS = process.env.PUBLIC_CLIPS?.split(',')

function isInPublic(path: string): boolean {
  if (CLIPS) return CLIPS.includes(path)
  return existsSync(join(process.cwd(), 'public', path))
}

/** A new demo clip wins, then Edward's own film, then a still picture. */
export function mediaFor(
  project: Project,
  exists: (path: string) => boolean = isInPublic
): ProjectMedia | null {
  const { demo, film, currentPicture } = project
  const alt = project.pictureAlt ?? project.name

  for (const clip of [demo, film]) {
    if (!(clip && exists(clip.video))) continue
    const poster = exists(clip.poster) ? clip.poster : currentPicture
    return {
      alt,
      hasSound: clip === film,
      video: clip.video,
      ...(poster ? { poster } : {}),
    }
  }

  const poster = demo && exists(demo.poster) ? demo.poster : currentPicture
  return poster ? { alt, hasSound: false, poster } : null
}

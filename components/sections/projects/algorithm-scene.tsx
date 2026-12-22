import cn from 'clsx'
import { DemoClip } from '@/components/ui/demo-clip'
import { mediaFor } from '@/lib/content/demos'
import { leadProject } from '@/lib/content/portfolio'
import { LeadText } from './lead-text'
import s from './scenes.module.css'
import { TweetCrowd } from './tweet-crowd'

export function AlgorithmScene() {
  const project = leadProject('x-recommendation-algorithm')
  const media = mediaFor(project)

  return (
    <article className={cn(s.scene, s.algorithm)}>
      <div className={s.crowdTrack}>
        <div className={s.crowdStage}>
          <TweetCrowd />
          <h2 className={s.name}>{project.name}</h2>
        </div>
      </div>
      <DemoClip
        className={s.wide}
        name={project.name}
        alt={media?.alt ?? project.name}
        video={media?.video}
        poster={media?.poster}
        hasSound={media?.hasSound}
        sizes="(max-width: 1500px) 100vw, 1440px"
      />
      <LeadText project={project} media={media} />
    </article>
  )
}

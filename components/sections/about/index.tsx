import type { ReactNode } from 'react'
import { Image } from '@/components/ui/image'
import {
  about,
  education,
  hackathonPhoto,
  linkedInReach,
  skills,
} from '@/lib/content/portfolio'
import s from './about.module.css'

interface FactProps {
  title: string
  children: ReactNode
}

function Fact({ title, children }: FactProps) {
  return (
    <div>
      <dt>{title}</dt>
      <dd>{children}</dd>
    </div>
  )
}

export function About() {
  return (
    <section id="about" className={s.about}>
      <div>
        <h2 className="section-heading">{about.heading}</h2>
        <div className={s.paragraphs}>
          {about.paragraphs.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
      </div>
      <figure className={s.photo}>
        <div className={s.photoFrame} data-floats="">
          <Image
            src={hackathonPhoto.src}
            alt={hackathonPhoto.alt}
            fill
            sizes="(max-width: 999px) 100vw, 400px"
          />
        </div>
        <figcaption>{hackathonPhoto.caption}</figcaption>
      </figure>
      <dl className={s.facts}>
        <Fact title="Languages">{skills.languages.join(', ')}</Fact>
        <Fact title="Software">{skills.software.join(', ')}</Fact>
        <Fact title={education.school}>
          {education.credential}. {education.date}. {education.honours}.
        </Fact>
        <Fact title="LinkedIn">{linkedInReach}</Fact>
      </dl>
    </section>
  )
}

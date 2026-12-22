import { Image } from '@/components/ui/image'
import {
  about,
  education,
  hackathonPhoto,
  linkedInReach,
  skills,
} from '@/lib/content/portfolio'
import s from './about.module.css'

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
        <div>
          <dt>Languages</dt>
          <dd>{skills.languages.join(', ')}</dd>
        </div>
        <div>
          <dt>Software</dt>
          <dd>{skills.software.join(', ')}</dd>
        </div>
        <div>
          <dt>{education.school}</dt>
          <dd>
            {education.credential}. {education.date}. {education.honours}.
          </dd>
        </div>
        <div>
          <dt>LinkedIn</dt>
          <dd>{linkedInReach}</dd>
        </div>
      </dl>
    </section>
  )
}

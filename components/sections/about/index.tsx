import { about, education, skills } from '@/lib/content/portfolio'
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
      </dl>
    </section>
  )
}

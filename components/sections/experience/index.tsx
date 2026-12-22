import { Emphasis } from '@/components/ui/emphasis'
import { Link } from '@/components/ui/link'
import { jobs } from '@/lib/content/portfolio'
import s from './experience.module.css'

export function Experience() {
  return (
    <section id="experience" className={s.experience}>
      <h2 className="section-heading">Experience</h2>
      <div className={s.jobs}>
        {jobs.map((job) => (
          <article key={job.company} className={s.job}>
            <div className={s.head}>
              <h3 className={s.title}>{job.title}</h3>
              <p className={s.company}>
                <Link href={job.companyUrl} className={s.link}>
                  {job.company}
                </Link>
                {job.companyNote && ` (${job.companyNote})`}
              </p>
              <p className={s.meta}>
                {job.start} to {job.end}
              </p>
              <p className={s.meta}>{job.location}</p>
            </div>
            <ul className={s.points}>
              {job.points.map((point) => (
                <li key={point}>
                  <Emphasis text={point} linkClassName={s.link} />
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </section>
  )
}

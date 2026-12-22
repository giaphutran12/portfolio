import { Emphasis } from '@/components/ui/emphasis'
import { Link } from '@/components/ui/link'
import { type Employer, employers, type Role } from '@/lib/content/portfolio'
import s from './experience.module.css'

function RoleEntry({ role }: { role: Role }) {
  return (
    <article className={s.role}>
      <div className={s.head}>
        <h4 className={s.title}>{role.title}</h4>
        <p>{role.dates}</p>
        <p>{role.location}</p>
        {role.client && (
          <p>
            Client:{' '}
            <Link href={role.client.href} className={s.link}>
              {role.client.label}
            </Link>
          </p>
        )}
      </div>
      <ul className={s.points}>
        {role.points.map((point) => (
          <li key={point}>
            <Emphasis text={point} linkClassName={s.link} />
          </li>
        ))}
      </ul>
    </article>
  )
}

function EmployerEntry({ employer }: { employer: Employer }) {
  return (
    <section className={s.employer} aria-label={employer.company}>
      <h3 className={s.company}>
        <Link href={employer.companyUrl}>{employer.company}</Link>
        {employer.companyNote && (
          <span className={s.note}>{employer.companyNote}</span>
        )}
      </h3>
      {employer.roles.map((role) => (
        <RoleEntry key={role.dates} role={role} />
      ))}
    </section>
  )
}

export function Experience() {
  return (
    <section id="experience" className={s.experience} data-tone="cream">
      <div className={s.inner}>
        <h2 className="section-heading">Experience</h2>
        {employers.map((employer) => (
          <EmployerEntry key={employer.company} employer={employer} />
        ))}
      </div>
    </section>
  )
}

import { Link } from '@/components/ui/link'
import { person } from '@/lib/content/portfolio'
import s from './contact.module.css'

const LINKS = [
  { label: 'Email', href: `mailto:${person.email}` },
  { label: 'GitHub', href: person.github },
  { label: 'LinkedIn', href: person.linkedin },
  { label: 'YouTube', href: person.youtube },
] as const

export function Contact() {
  return (
    <section id="contact" className={s.contact}>
      <h2 className={s.heading}>Let’s connect</h2>
      <ul className={s.links}>
        {LINKS.map((link) => (
          <li key={link.label}>
            <Link href={link.href} className={s.link} data-floats="">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
      <p className={s.copyright}>© 2026 Edward Tran, Vancouver</p>
    </section>
  )
}

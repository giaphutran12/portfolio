import { Link } from '@/components/ui/link'
import { person } from '@/lib/content/portfolio'
import { Scene } from './scene'
import s from './site-footer.module.css'

const CONTACT_LINKS = [
  { label: 'Email', href: `mailto:${person.email}` },
  { label: 'GitHub', href: person.github },
  { label: 'LinkedIn', href: person.linkedin },
  { label: 'YouTube', href: person.youtube },
  { label: 'X', href: person.x },
] as const

const PAGE_LINKS = [
  { label: person.name, href: '#hero' },
  { label: 'About', href: '#about' },
  { label: 'Projects', href: '#projects' },
  { label: 'Experience', href: '#experience' },
] as const

/** The end of the page: a black sky with the links in it, over an engraving. */
export function SiteFooter() {
  return (
    <footer className={s.footer}>
      <div className={s.sky}>
        <ul className={s.contact}>
          {CONTACT_LINKS.map((link) => (
            <li key={link.label}>
              <Link href={link.href} className={s.contactLink}>
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
        <div className={s.small}>
          <nav aria-label="Footer">
            <ul className={s.pages}>
              {PAGE_LINKS.map((link) => (
                <li key={link.label}>
                  <Link href={link.href} className={s.pageLink}>
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <p className={s.copyright}>© 2026 {person.name}, Vancouver</p>
        </div>
      </div>
      <Scene />
    </footer>
  )
}

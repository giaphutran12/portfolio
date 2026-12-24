import { Link } from '@/components/ui/link'
import { contactLinks, person } from '@/lib/content/portfolio'
import { Scene } from './scene'
import s from './site-footer.module.css'

const PAGE_LINKS = [
  { label: person.name, href: '#hero' },
  { label: 'About', href: '#about' },
  { label: 'Projects', href: '#projects' },
  { label: 'Experience', href: '#experience' },
] as const

const linkItems = (
  links: readonly { label: string; href: string }[],
  className: string | undefined
) =>
  links.map(({ label, href }) => (
    <li key={label}>
      <Link href={href} className={className}>
        {label}
      </Link>
    </li>
  ))

/** The end of the page: a black sky with the links in it, over an engraving. */
export function SiteFooter() {
  return (
    <footer className={s.footer}>
      <div className={s.sky}>
        <ul className={s.contact}>{linkItems(contactLinks, s.contactLink)}</ul>
        <div className={s.small}>
          <nav aria-label="Footer">
            <ul className={s.pages}>{linkItems(PAGE_LINKS, s.pageLink)}</ul>
          </nav>
          <p className={s.copyright}>© 2026 {person.name}, Vancouver</p>
        </div>
      </div>
      <Scene />
    </footer>
  )
}

'use client'

import cn from 'clsx'
import {
  type MouseEvent,
  type Ref,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from 'react'
import { Link } from '@/components/ui/link'
import { goTo, journey } from '@/lib/climb'
import { prefersStillness } from '@/lib/climb-start'
import { useStore } from '@/lib/hooks/store'
import { breakpoints } from '@/styles/config'
import s from './header.module.css'

const NAV_LINKS = [
  { id: 'about', label: 'About' },
  { id: 'projects', label: 'Projects' },
  { id: 'experience', label: 'Experience' },
  { id: 'contact', label: 'Contact' },
] as const
const SCROLLED_AFTER = 8

const closeNav = () => useStore.getState().setIsNavOpened(false)

function useIsScrolled(): boolean {
  const [isScrolled, setIsScrolled] = useState(false)

  useEffect(() => {
    const handleScroll = () => setIsScrolled(journey() > SCROLLED_AFTER)
    handleScroll()
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  return isScrolled
}

function useScrollLock(isLocked: boolean) {
  useEffect(() => {
    const { classList } = document.documentElement
    classList.toggle('overflow-hidden', isLocked)
    return () => classList.remove('overflow-hidden')
  }, [isLocked])
}

function stopAfter(
  stops: readonly HTMLElement[],
  isBackwards: boolean
): HTMLElement | undefined {
  const active = document.activeElement
  const first = stops[0]
  const last = stops.at(-1)
  if (!stops.some((stop) => stop === active)) return first
  if (isBackwards) return active === first ? last : undefined
  return active === last ? first : undefined
}

function keepTabInside(event: KeyboardEvent, stops: readonly HTMLElement[]) {
  const next = stopAfter(stops, event.shiftKey)
  if (!next) return
  event.preventDefault()
  next.focus()
}

interface MenuRefs {
  navRef: RefObject<HTMLElement | null>
  hamburgerRef: RefObject<HTMLButtonElement | null>
}

function useMenuKeys(isOpened: boolean, { navRef, hamburgerRef }: MenuRefs) {
  useEffect(() => {
    if (!isOpened) return

    const handleKeyDown = (event: KeyboardEvent) => {
      const hamburger = hamburgerRef.current
      const nav = navRef.current
      if (event.key === 'Escape' && !event.defaultPrevented) closeNav()
      if (event.key === 'Tab' && hamburger && nav) {
        keepTabInside(event, [hamburger, ...nav.querySelectorAll('a')])
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpened, navRef, hamburgerRef])
}

function useMenuFocus(isOpened: boolean, { navRef, hamburgerRef }: MenuRefs) {
  const wasOpenedRef = useRef(false)

  useEffect(() => {
    if (isOpened) navRef.current?.querySelector('a')?.focus()
    else if (wasOpenedRef.current) hamburgerRef.current?.focus()
    wasOpenedRef.current = isOpened
  }, [isOpened, navRef, hamburgerRef])
}

function useCloseOnDesktop() {
  useEffect(() => {
    const desktop = window.matchMedia(`(min-width: ${breakpoints.dt}px)`)
    const closeOnDesktop = () => {
      if (desktop.matches) closeNav()
    }

    closeOnDesktop()
    desktop.addEventListener('change', closeOnDesktop)
    return () => desktop.removeEventListener('change', closeOnDesktop)
  }, [])
}

function goToSection(section: HTMLElement) {
  goTo(section, prefersStillness())
  section.setAttribute('tabindex', '-1')
  section.focus({ preventScroll: true })
  window.history.replaceState(null, '', `#${section.id}`)
}

function warnOfMissing(sectionId: string) {
  if (process.env.NODE_ENV !== 'development') return
  console.warn(`[header] nav target "#${sectionId}" not found`)
}

type SectionClick = (event: MouseEvent<HTMLElement>, sectionId: string) => void

function useSectionClick(): SectionClick {
  const frameRef = useRef(0)

  useEffect(
    () => () => {
      closeNav()
      cancelAnimationFrame(frameRef.current)
    },
    []
  )

  return (event, sectionId) => {
    event.preventDefault()
    closeNav()
    const section = document.getElementById(sectionId)
    if (!section) return warnOfMissing(sectionId)

    cancelAnimationFrame(frameRef.current)
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = requestAnimationFrame(() => goToSection(section))
    })
  }
}

interface NavLinksProps {
  className: string | undefined
  linkClassName: string | undefined
  onSectionClick: SectionClick
}

function NavLinks({ className, linkClassName, onSectionClick }: NavLinksProps) {
  return (
    <ul className={className}>
      {NAV_LINKS.map(({ id, label }) => (
        <li key={id}>
          <Link
            href={`#${id}`}
            onClick={(event) => onSectionClick(event, id)}
            className={linkClassName}
          >
            {label}
          </Link>
        </li>
      ))}
    </ul>
  )
}

interface HamburgerProps {
  ref: Ref<HTMLButtonElement>
  isOpened: boolean
  onClick: () => void
}

function Hamburger({ ref, isOpened, onClick }: HamburgerProps) {
  return (
    <button
      ref={ref}
      className={cn(s.hamburger, isOpened && s.isOpen)}
      onClick={onClick}
      type="button"
      aria-label={isOpened ? 'Close navigation menu' : 'Open navigation menu'}
      aria-expanded={isOpened}
      aria-controls="mobile-nav"
    >
      <span className={cn(s.hamburgerLine, s.line1)} />
      <span className={cn(s.hamburgerLine, s.line2)} />
      <span className={cn(s.hamburgerLine, s.line3)} />
    </button>
  )
}

interface MobileNavProps {
  ref: Ref<HTMLElement>
  onSectionClick: SectionClick
}

function MobileNav({ ref, onSectionClick }: MobileNavProps) {
  const closeOnBackdrop = (event: MouseEvent<HTMLElement>) => {
    if (event.target === event.currentTarget) closeNav()
  }

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the Escape handler is the keyboard equivalent of the backdrop tap
    <nav
      ref={ref}
      id="mobile-nav"
      className={s.navMobile}
      data-testid="nav-mobile"
      onClick={closeOnBackdrop}
    >
      <NavLinks
        className={s.navListMobile}
        linkClassName={s.navLinkMobile}
        onSectionClick={onSectionClick}
      />
    </nav>
  )
}

export function Header() {
  const isNavOpened = useStore((state) => state.isNavOpened)
  const setIsNavOpened = useStore((state) => state.setIsNavOpened)
  const navRef = useRef<HTMLElement>(null)
  const hamburgerRef = useRef<HTMLButtonElement>(null)

  const isScrolled = useIsScrolled()
  useScrollLock(isNavOpened)
  const handleSectionClick = useSectionClick()
  useMenuKeys(isNavOpened, { navRef, hamburgerRef })
  useMenuFocus(isNavOpened, { navRef, hamburgerRef })
  useCloseOnDesktop()

  return (
    <header
      className={cn(
        s.header,
        isScrolled && s.isScrolled,
        isNavOpened && s.isNavOpen
      )}
      data-testid="nav-header"
    >
      <div className={s.container}>
        <Link
          href="#hero"
          className={s.logo}
          aria-label="ET, back to top"
          onClick={(event) => handleSectionClick(event, 'hero')}
        >
          ET
        </Link>
        <nav className={s.navDesktop} aria-label="Sections">
          <NavLinks
            className={s.navList}
            linkClassName={s.navLink}
            onSectionClick={handleSectionClick}
          />
        </nav>
        <Hamburger
          ref={hamburgerRef}
          isOpened={isNavOpened}
          onClick={() => setIsNavOpened(!isNavOpened)}
        />
      </div>
      {isNavOpened && (
        <MobileNav ref={navRef} onSectionClick={handleSectionClick} />
      )}
    </header>
  )
}

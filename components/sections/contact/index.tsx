'use client'

import { type KeyboardEvent, useRef, useState } from 'react'
import { Link } from '@/components/ui/link'
import { contactLinks } from '@/lib/content/portfolio'
import s from './contact.module.css'

/** The last words are a button: the ways to write open right under them. */
export function Contact() {
  const [isOpen, setIsOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)

  const closeOnEscape = ({ key }: KeyboardEvent) => {
    if (key !== 'Escape' || !isOpen) return
    setIsOpen(false)
    button.current?.focus()
  }

  return (
    <section id="contact" className={s.contact}>
      <h2 className={s.heading}>
        <button
          ref={button}
          type="button"
          className={s.words}
          aria-expanded={isOpen}
          aria-controls="contact-links"
          onClick={() => setIsOpen(!isOpen)}
          onKeyDown={closeOnEscape}
        >
          Let’s connect
        </button>
      </h2>
      <ul
        id="contact-links"
        className={s.links}
        inert={!isOpen}
        data-open={isOpen || undefined}
      >
        {contactLinks.map(({ label, href }) => (
          <li key={label}>
            <Link href={href} className={s.link} onKeyDown={closeOnEscape}>
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

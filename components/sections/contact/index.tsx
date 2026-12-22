import s from './contact.module.css'

/** Only the words. The links stand right below, in the sky of the footer. */
export function Contact() {
  return (
    <section id="contact" className={s.contact}>
      <h2 className={s.heading}>Let’s connect</h2>
    </section>
  )
}

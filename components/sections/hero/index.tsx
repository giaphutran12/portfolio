import { ScrambleName } from '@/components/effects/scramble-name'
import { person } from '@/lib/content/portfolio'
import s from './hero.module.css'

export function Hero() {
  return (
    <section id="hero" className={s.hero}>
      <h1 className={s.name} aria-label={person.name} data-testid="hero-name">
        <ScrambleName name={person.name} />
      </h1>
      <div className={s.intro}>
        <p className={s.role}>{person.role}</p>
        <p className={`${s.now} text-balance`}>{person.now}</p>
        <p className={`${s.now} text-balance`}>{person.before}</p>
      </div>
    </section>
  )
}

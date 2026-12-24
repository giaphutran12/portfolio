import { OPENS_MS } from './climb'
import { Count } from './count'
import s from './opening.module.css'
import { RING } from './ring'

/**
 * Runs before anything is painted. The page underneath is complete, so without
 * scripts, with reduced motion or later in the visit nothing covers it. The
 * timer opens the page even if the rest of the scripts never arrive.
 */
const START = `try{if(!sessionStorage.getItem('opened')&&!matchMedia('(prefers-reduced-motion: reduce)').matches){var r=document.documentElement;r.dataset.opening='yes';performance.mark('opening');setTimeout(function(){if(!r.dataset.opening)return;r.dataset.opening='done';setTimeout(function(){delete r.dataset.opening},${OPENS_MS})},9000)}}catch(e){}`

/** The first screen of a visit: a koi swims a ring of ink, and it opens. */
export function Opening() {
  return (
    <>
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed text, and it has to run before the first paint */}
      <script dangerouslySetInnerHTML={{ __html: START }} />
      <div
        className={s.cover}
        aria-hidden="true"
        data-cover=""
        suppressHydrationWarning
      >
        <div className={s.dark} suppressHydrationWarning />
        <canvas className={s.ring} suppressHydrationWarning />
        <Count />
      </div>
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed text, and it moves before the other scripts are here */}
      <script dangerouslySetInnerHTML={{ __html: RING }} />
    </>
  )
}

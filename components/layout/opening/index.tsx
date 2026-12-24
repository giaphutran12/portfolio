import { KEEPS_STILL } from '@/lib/climb-start'
import { OPENS_MS } from './climb'
import { Count } from './count'
import s from './opening.module.css'
import { RING } from './ring'

const START = `try{if(!sessionStorage.getItem('opened')&&!matchMedia('${KEEPS_STILL}').matches){var r=document.documentElement;r.dataset.opening='yes';performance.mark('opening');setTimeout(function(){if(!r.dataset.opening)return;r.dataset.opening='done';setTimeout(function(){delete r.dataset.opening},${OPENS_MS})},9000)}}catch(e){}`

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

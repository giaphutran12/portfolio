import { Count } from './count'
import { HAIRS } from './hairs'
import s from './opening.module.css'

/**
 * Runs before anything is painted. The page underneath is complete, so without
 * scripts, with reduced motion or later in the visit nothing covers it. The
 * timer opens the page even if the rest of the scripts never arrive.
 */
const START = `try{if(!sessionStorage.getItem('opened')&&!matchMedia('(prefers-reduced-motion: reduce)').matches){var r=document.documentElement;r.dataset.opening='yes';performance.mark('opening');setTimeout(function(){delete r.dataset.opening},9000)}}catch(e){}`

/** The first screen of a visit: a count to 100 and a brush stroke that fills. */
export function Opening() {
  return (
    <>
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed text, and it has to run before the first paint */}
      <script dangerouslySetInnerHTML={{ __html: START }} />
      <div className={s.cover} aria-hidden="true" data-cover="">
        <Count className={s.count} />
        <svg className={s.stroke} viewBox="0 0 600 64" aria-hidden="true">
          {(['dry', 'wet'] as const).map((layer) => (
            <g key={layer} className={s[layer]}>
              {HAIRS.map(({ path, width, lag }) => (
                <path
                  key={path}
                  d={path}
                  pathLength="1"
                  strokeWidth={width}
                  style={{ '--lag': lag } as React.CSSProperties}
                />
              ))}
            </g>
          ))}
        </svg>
      </div>
    </>
  )
}

import {
  type BorderLine,
  borderLineBox,
  findBorderLines,
} from '@/components/effects/koi/page-parts/border-lines'
import { Covers } from '@/components/effects/koi/page-parts/covers'
import {
  findWords,
  type Words,
} from '@/components/effects/koi/page-parts/find-words'
import { putUnder } from '@/components/effects/koi/page-parts/under-water'
import {
  boxOf,
  WordPictures,
} from '@/components/effects/koi/page-parts/word-pictures'
import type { Box } from '@/components/effects/koi/shared/box'
import type { Band, Line, Print } from '@/components/effects/koi/water/pond'
import { calmFor, touches } from '@/components/effects/koi/water/touched-areas'
import { Floats } from './floating-media'
import { groundOf } from './page-layout'
import type { WindowNow } from './window-now'

interface Moment {
  now: WindowNow
  nowMs: number
  /** From the top of the canvas to the top of the window. */
  offset: number
  canvasHeight: number
  /** Where the surface moves, in canvas pixels. */
  wet: readonly Box[]
}

interface PlacedWords {
  words: Words
  /** Null for a block that nobody sees. */
  box: Box | null
}

interface PlacedLine {
  rule: BorderLine
  line: Line
  isHidden: boolean
}

const isTouched = (box: Box, wet: readonly Box[]) =>
  wet.some((spot) => touches(spot, box))

/** Everything on the page that the pond bends or keeps off. */
export class PagePieces {
  words: Words[] = []
  private readonly pictures: WordPictures
  private readonly lids = new Covers()
  private readonly floats = new Floats(this.lids)
  private rules: BorderLine[] = []
  private sections: { element: Element; ground: Band['ground'] }[] = []
  private readonly seen = new Set<Element>()
  private readonly seer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) this.noteSeen(entry)
    },
    { rootMargin: '15% 0px' }
  )

  constructor(gl: WebGL2RenderingContext) {
    this.pictures = new WordPictures(gl)
  }

  private noteSeen({ target, isIntersecting }: IntersectionObserverEntry) {
    if (isIntersecting) {
      this.seen.add(target)
      return
    }
    this.seen.delete(target)
    const words = this.words.find(({ element }) => element === target)
    if (words) this.pictures.forget(words)
  }

  /** Looks through the whole page again, one part after the other. */
  *find(): Generator<void> {
    this.letGo()
    this.seen.clear()
    const main = document.getElementById('main-content')
    const footer = document.querySelector('footer')
    for (const part of [...(main?.children ?? []), footer]) {
      if (!(part instanceof HTMLElement)) continue
      this.words.push(...findWords(part))
      yield
      if (part === footer) continue
      this.rules.push(...findBorderLines(part))
      yield
    }
    this.sections = Array.from(
      document.querySelectorAll('[data-tone="light"]'),
      (element) => ({ element, ground: groundOf(element) })
    )
    for (const { element } of this.words) this.seer.observe(element)
    if (main) this.lids.find(main)
  }

  private letGo() {
    this.seer.disconnect()
    for (const words of this.words) this.pictures.forget(words)
    for (const rule of this.rules) putUnder(rule, false)
    this.words = []
    this.rules = []
  }

  /** Only reads. The page may be written to once all of this is known. */
  read(moment: Moment) {
    const { now, nowMs, offset, canvasHeight, wet } = moment
    this.lids.look(now.height)
    return {
      words: this.words.map((words) => this.placeWords(words, moment)),
      lines: this.rules.map((rule) => this.placeLine(rule, moment)),
      sections: this.sections.map(({ element, ground }) => ({
        ground,
        rect: element.getBoundingClientRect(),
      })),
      ...this.floats.read(wet, { nowMs, offset, canvasHeight }),
    }
  }

  private placeWords(words: Words, { now, offset }: Moment): PlacedWords {
    const isSeen = this.seen.has(words.element) && !this.isHidden(words)
    if (!isSeen) return { words, box: null }
    const box = boxOf(words, now.pixelRatio)
    return { words, box: { ...box, top: box.top + offset } }
  }

  /** Links that are not open yet have a place, but nothing to show. */
  private isHidden({ element }: Words) {
    if (element.closest('[inert]')) return true
    return this.lids.hides(element, element.getBoundingClientRect())
  }

  private placeLine(rule: BorderLine, { now, offset }: Moment): PlacedLine {
    const box = borderLineBox(rule, now.pixelRatio)
    const isHidden = this.lids.hides(rule.element, box)
    const line = { ...box, top: box.top + offset, paint: rule.paint }
    return { rule, line, isHidden }
  }

  /** Hides the words the water moves, and hands them over to be drawn. */
  sinkWords(places: readonly PlacedWords[], { wet, now }: Moment): Print[] {
    const { pictures } = this
    pictures.turn(now.pixelRatio)
    const prints = places.flatMap(({ words, box }) => {
      const isBent = box !== null && isTouched(box, wet) && pictures.sink(words)
      if (!isBent) putUnder(words, false)
      return isBent ? [{ words, box }] : []
    })
    const waiting = places.find(({ words, box }) => box && !words.texture)
    if (waiting) pictures.prepare(waiting.words)
    return prints
  }

  /** The same for thin lines. */
  sinkLines(places: readonly PlacedLine[], { wet }: Moment): Line[] {
    return places.flatMap(({ rule, line, isHidden }) => {
      const isBent = !isHidden && isTouched(line, wet)
      putUnder(rule, isBent)
      return isBent ? [line] : []
    })
  }

  drop() {
    this.letGo()
    this.pictures.drop()
  }
}

/** Where the water keeps quiet, so that words can be read. */
export const calmBoxes = (places: readonly PlacedWords[]): Box[] =>
  places.flatMap(({ box }) => (box ? [calmFor(box)] : []))

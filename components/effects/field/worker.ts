import type { Field } from './field'
import type { FieldMessage, FieldReport } from './messages'
import { openField } from './open-field'

type Start = Extract<FieldMessage, { type: 'start' }>

let field: Field | null = null
/** What the page said while the graphics card was still getting ready. */
let early: FieldMessage[] | null = []

function tell(data: FieldMessage) {
  if (!field) return
  if (data.type === 'resize') field.resize(data.size)
  else if (data.type === 'trace') field.trace(data.places)
  else if (data.type === 'drop') field.drop(data.x, data.y)
  else if (data.type === 'leave') field.leave()
  else if (data.type === 'scroll') field.scroll(data.by)
  else if (data.type === 'swimmers') field.setSwimmers(data.swimmers)
  else if (data.type === 'mood') field.setMood(data.leaving, data.isVisible)
}

async function start(message: Start) {
  try {
    const { canvas, canForce, small } = message
    field = await openField(canvas, { canForce, small, seed: Math.random() })
  } catch (error: unknown) {
    const reason = error instanceof Error ? error.message : 'unknown'
    console.warn(`[field] the water did not start: ${reason}`)
  }
  for (const data of early ?? []) tell(data)
  early = null
  const report: FieldReport = {
    type: 'renderer',
    name: field?.name ?? 'nothing',
  }
  self.postMessage(report)
}

self.addEventListener('message', ({ data }: MessageEvent<FieldMessage>) => {
  if (data.type === 'start') start(data)
  else if (early) early.push(data)
  else tell(data)
})

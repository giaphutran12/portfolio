import { Field } from './field'
import type { FieldMessage, FieldReport } from './messages'

let field: Field | null = null

function start(message: Extract<FieldMessage, { type: 'start' }>) {
  field = Field.on(message.canvas, message)
  const report: FieldReport = {
    type: 'renderer',
    name: field?.name ?? 'nothing',
  }
  self.postMessage(report)
}

self.addEventListener('message', ({ data }: MessageEvent<FieldMessage>) => {
  if (data.type === 'start') start(data)
  else if (data.type === 'resize') field?.resize(data.size)
  else if (data.type === 'point') field?.point(data.x, data.y)
  else if (data.type === 'leave') field?.leave()
  else if (data.type === 'scroll') field?.scroll(data.by)
  else if (data.type === 'swimmers') field?.setSwimmers(data.swimmers)
  else if (data.type === 'bodies') field?.setBodies(data.bodies)
  else field?.setMood(data.leaving, data.isVisible)
})

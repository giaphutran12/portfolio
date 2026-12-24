import type { Column } from '@/components/effects/koi/drawing/packed-shapes'

type Rows = readonly (readonly number[])[]

const BYTE_SCALE = 127

const widthOf = ([first = []]: Rows) => first.length

export const shortColumn = (rows: Rows, scale: number): Column => ({
  wide: widthOf(rows),
  data: Int16Array.from(rows.flat(), (value) => Math.round(value * scale)),
})

export const wholeColumn = (rows: Rows): Column => ({
  wide: widthOf(rows),
  data: Int8Array.from(rows.flat()),
})

export const asByte = (share: number) => Math.round(share * BYTE_SCALE)

/** Headings on the page, where y grows downward. */
export const UP = -Math.PI / 2
export const DOWN = Math.PI / 2

export interface Point {
  x: number
  y: number
}

export const DEGREE = Math.PI / 180

export function clamp(value: number, low = 0, high = 1): number {
  return Math.max(low, Math.min(high, value))
}

export function mix(from: number, to: number, share: number): number {
  return from + (to - from) * share
}

/** 0 before `start`, 1 after `end`, smooth between. */
export function rise(start: number, end: number, value: number): number {
  const share = clamp((value - start) / (end - start))
  return share * share * (3 - 2 * share)
}

/** Reads a smooth value out of evenly spaced samples, `share` from 0 to 1. */
export function sample(values: readonly number[], share: number): number {
  const place = clamp(share) * (values.length - 1)
  const index = Math.min(values.length - 2, Math.floor(place))
  const from = values[index] ?? 0
  const to = values[index + 1] ?? from
  const rest = place - index
  return mix(from, to, rest * rest * (3 - 2 * rest))
}

/** The same "random" number for the same seed, 0 to 1. */
export function chance(seed: number): number {
  const wild = Math.sin(seed * 127.1 + 311.7) * 43758.5453
  return wild - Math.floor(wild)
}

export function turnBetween(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from))
}

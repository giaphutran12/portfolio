import { clamp } from '@/utils/math'

/** 0 before `start`, 1 after `end`, smooth between. */
export function rise(start: number, end: number, value: number): number {
  const share = clamp(0, (value - start) / (end - start), 1)
  return share * share * (3 - 2 * share)
}

/** The share that is left when something loses most of itself in `life`. */
export const leftAfter = (seconds: number, life: number) =>
  Math.exp(-seconds / life)

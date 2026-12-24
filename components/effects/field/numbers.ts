import { clamp } from '@/utils/math'

export function rise(start: number, end: number, value: number): number {
  const share = clamp(0, (value - start) / (end - start), 1)
  return share * share * (3 - 2 * share)
}

export const leftAfter = (seconds: number, life: number) =>
  Math.exp(-seconds / life)

import Tempus from 'tempus'

const readQueue: Array<() => unknown> = []
const writeQueue: Array<() => unknown> = []

Tempus.add(
  () => {
    for (const fn of readQueue) fn()
    readQueue.length = 0

    for (const fn of writeQueue) fn()
    writeQueue.length = 0
  },
  { priority: 1000 }
)

export function measure<T>(fn: () => T): Promise<T> {
  return new Promise((resolve) => {
    readQueue.push(() => resolve(fn()))
  })
}

export function mutate<T>(fn: () => T): Promise<T> {
  return new Promise((resolve) => {
    writeQueue.push(() => resolve(fn()))
  })
}

export async function batch<T extends unknown[]>(
  reads: { [K in keyof T]: () => T[K] },
  write: (results: T) => void
): Promise<void> {
  const results = (await Promise.all(reads.map((fn) => measure(fn)))) as T
  await mutate(() => write(results))
}

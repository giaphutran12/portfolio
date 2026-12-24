import * as p from '@clack/prompts'

export function orQuit<T>(answer: T | symbol, farewell: string): T {
  if (p.isCancel(answer)) quit(farewell)
  return answer as T
}

export function quit(farewell: string): never {
  p.cancel(farewell)
  process.exit(0)
}

export const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error)

export async function showProgress<T>(
  title: string,
  work: () => Promise<T>,
  outcome: (result: T) => string
) {
  const spinner = p.spinner()
  spinner.start(title)
  spinner.stop(outcome(await work()))
}

export function runScript(main: () => Promise<void>, failure: string) {
  main().catch((error) => {
    p.log.error(`${failure}: ${error.message}`)
    process.exit(1)
  })
}

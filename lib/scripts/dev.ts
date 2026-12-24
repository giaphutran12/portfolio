import { bunExecutable, colorEnv } from './utils'

const isHttps = process.argv.includes('--https')
const isInspect = process.argv.includes('--inspect')

const nextDevArgs = [bunExecutable, 'next', 'dev']
if (isHttps) nextDevArgs.push('--experimental-https')
if (isInspect) nextDevArgs.push('--inspect')

const devEnv = colorEnv()

const processes = [
  Bun.spawn(
    [bunExecutable, '--watch', './lib/styles/scripts/setup-styles.ts'],
    {
      stdout: 'inherit',
      stderr: 'inherit',
      env: devEnv,
    }
  ),

  Bun.spawn(nextDevArgs, {
    stdout: 'inherit',
    stderr: 'inherit',
    env: devEnv,
  }),
]

const cleanup = () => {
  for (const proc of processes) {
    proc.kill()
  }
  process.exit(0)
}

process.on('SIGINT', cleanup)
process.on('SIGTERM', cleanup)

await Promise.race(processes.map((p) => p.exited))
cleanup()

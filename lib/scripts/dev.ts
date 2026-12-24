export {}

const bun = process.execPath
const env = { ...process.env, FORCE_COLOR: '1' }
const { stdout, stderr } = { stdout: 'inherit', stderr: 'inherit' } as const

const nextDev = [bun, 'next', 'dev']
if (Bun.argv.includes('--https')) nextDev.push('--experimental-https')
if (Bun.argv.includes('--inspect')) nextDev.push('--inspect')

const processes = [
  [bun, '--watch', './lib/styles/scripts/setup-styles.ts'],
  nextDev,
].map((command) => Bun.spawn(command, { stdout, stderr, env }))

function stopAll() {
  for (const running of processes) running.kill()
  process.exit(0)
}

process.on('SIGINT', stopAll)
process.on('SIGTERM', stopAll)

await Promise.race(processes.map(({ exited }) => exited))
stopAll()

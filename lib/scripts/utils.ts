import { access, mkdir, rm } from 'node:fs/promises'

export const projectRoot = process.cwd()

export const resolvePath = (path: string): string => `${projectRoot}/${path}`

export const pathExists = async (path: string): Promise<boolean> => {
  try {
    await access(path)
    return true
  } catch {
    return false
  }
}

const removeIfThere = async (
  path: string,
  isThere: (path: string) => Promise<boolean>,
  dryRun: boolean
): Promise<boolean> => {
  try {
    const fullPath = resolvePath(path)
    if (!(await isThere(fullPath))) return false

    if (!dryRun) await rm(fullPath, { recursive: true, force: true })
    return true
  } catch {
    return false
  }
}

export const removeDir = (path: string, dryRun = false): Promise<boolean> =>
  removeIfThere(path, pathExists, dryRun)

export const removeFile = (path: string, dryRun = false): Promise<boolean> =>
  removeIfThere(path, (file) => Bun.file(file).exists(), dryRun)

export const createDir = async (path: string): Promise<void> => {
  await mkdir(resolvePath(path), { recursive: true })
}

export const bunExecutable = process.execPath

export const platform = process.platform

export const isWindows = platform === 'win32'

export const isMacOS = platform === 'darwin'

export const isLinux = platform === 'linux'

const FLAGS = {
  dryRun: ['--dry-run', '-d'],
  verbose: ['--verbose', '-v'],
  help: ['--help', '-h'],
}

export const parseCliFlags = (argv: string[] = process.argv.slice(2)) => {
  const isGiven = (names: string[]) => names.some((name) => argv.includes(name))
  const known = Object.values(FLAGS).flat()

  return {
    dryRun: isGiven(FLAGS.dryRun),
    verbose: isGiven(FLAGS.verbose),
    help: isGiven(FLAGS.help),
    args: argv.filter((arg) => !known.includes(arg)),
  }
}

const CLIPBOARD_COMMANDS: Partial<Record<NodeJS.Platform, string[][]>> = {
  darwin: [['pbcopy']],
  linux: [
    ['xclip', '-selection', 'clipboard'],
    ['xsel', '--clipboard', '--input'],
  ],
  win32: [['clip']],
}

const pipeInto = async (command: string[], text: string): Promise<boolean> => {
  try {
    const proc = Bun.spawn(command, { stdin: 'pipe' })
    proc.stdin.write(text)
    proc.stdin.end()
    return (await proc.exited) === 0
  } catch {
    return false
  }
}

export const copyToClipboard = async (text: string): Promise<boolean> => {
  for (const command of CLIPBOARD_COMMANDS[platform] ?? []) {
    if (await pipeInto(command, text)) return true
  }
  return false
}

export const colors = {
  green: (s: string) => `\x1b[32m${s}\x1b[0m`,
  red: (s: string) => `\x1b[31m${s}\x1b[0m`,
  yellow: (s: string) => `\x1b[33m${s}\x1b[0m`,
  dim: (s: string) => `\x1b[2m${s}\x1b[0m`,
}

export class Report {
  private passed = 0
  private failed = 0

  pass(message: string) {
    console.log(`${colors.green('✓')} ${message}`)
    this.passed++
  }

  fail(message: string, fix?: string) {
    console.log(`${colors.red('✗')} ${message}`)
    if (fix) console.log(`  ${colors.dim(`Fix: ${fix}`)}`)
    this.failed++
  }

  doubt(message: string) {
    console.log(
      `${colors.yellow('?')} ${message} ${colors.dim('(check failed)')}`
    )
    this.failed++
  }

  finish(goodNews: string, command: string): never {
    if (this.failed === 0) {
      console.log(colors.green(`All ${this.passed} checks passed! ${goodNews}`))
    } else {
      console.log(
        `${colors.green(`${this.passed} passed`)}, ${colors.red(`${this.failed} failed`)}`
      )
      console.log(
        colors.dim(`\nFix the issues above and run again: bun run ${command}`)
      )
    }
    console.log('')
    process.exit(this.failed > 0 ? 1 : 0)
  }
}

export const spawn = (
  args: string[],
  options: {
    env?: Record<string, string | undefined>
    cwd?: string
    stdin?: 'inherit' | 'pipe'
    stdout?: 'inherit' | 'pipe'
    stderr?: 'inherit' | 'pipe'
  } = {}
) => {
  const spawnOptions: Parameters<typeof Bun.spawn>[1] = {
    stdin: options.stdin ?? 'inherit',
    stdout: options.stdout ?? 'inherit',
    stderr: options.stderr ?? 'inherit',
  }

  if (options.cwd) spawnOptions.cwd = options.cwd
  if (options.env) spawnOptions.env = options.env

  return Bun.spawn(args, spawnOptions)
}

export const colorEnv = (): Record<string, string | undefined> => {
  const env = { ...process.env, FORCE_COLOR: '1' } as Record<
    string,
    string | undefined
  >
  delete env.NO_COLOR
  return env
}

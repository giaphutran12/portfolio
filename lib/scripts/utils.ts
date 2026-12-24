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

export const removeDir = async (
  path: string,
  dryRun = false
): Promise<boolean> => {
  try {
    const fullPath = resolvePath(path)

    if (!(await pathExists(fullPath))) {
      return false
    }

    if (!dryRun) {
      await rm(fullPath, { recursive: true, force: true })
    }
    return true
  } catch {
    return false
  }
}

export const removeFile = async (
  path: string,
  dryRun = false
): Promise<boolean> => {
  try {
    const fullPath = resolvePath(path)
    const file = Bun.file(fullPath)
    const exists = await file.exists()

    if (!exists) return false

    if (!dryRun) {
      await rm(fullPath, { force: true })
    }
    return true
  } catch {
    return false
  }
}

export const createDir = async (path: string): Promise<void> => {
  await mkdir(resolvePath(path), { recursive: true })
}

export const bunExecutable = process.execPath

export const platform = process.platform

export const isWindows = platform === 'win32'

export const isMacOS = platform === 'darwin'

export const isLinux = platform === 'linux'

export const parseCliFlags = (
  argv: string[] = process.argv.slice(2)
): {
  dryRun: boolean
  verbose: boolean
  help: boolean
  args: string[]
} => {
  return {
    dryRun: argv.includes('--dry-run') || argv.includes('-d'),
    verbose: argv.includes('--verbose') || argv.includes('-v'),
    help: argv.includes('--help') || argv.includes('-h'),
    args: argv.filter(
      (arg) =>
        !['--dry-run', '-d', '--verbose', '-v', '--help', '-h'].includes(arg)
    ),
  }
}

export const copyToClipboard = async (text: string): Promise<boolean> => {
  try {
    if (isMacOS) {
      const proc = Bun.spawn(['pbcopy'], { stdin: 'pipe' })
      proc.stdin.write(text)
      proc.stdin.end()
      await proc.exited
      return proc.exitCode === 0
    }

    if (isLinux) {
      for (const cmd of [
        ['xclip', '-selection', 'clipboard'],
        ['xsel', '--clipboard', '--input'],
      ]) {
        try {
          const proc = Bun.spawn(cmd, { stdin: 'pipe' })
          proc.stdin.write(text)
          proc.stdin.end()
          await proc.exited
          if (proc.exitCode === 0) return true
        } catch {}
      }
      return false
    }

    if (isWindows) {
      const proc = Bun.spawn(['clip'], { stdin: 'pipe' })
      proc.stdin.write(text)
      proc.stdin.end()
      await proc.exited
      return proc.exitCode === 0
    }

    return false
  } catch {
    return false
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

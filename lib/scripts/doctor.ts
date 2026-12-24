#!/usr/bin/env bun

import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { coreEnvSchema } from '../utils/validation'
import { colors, Report } from './utils'

const ROOT = process.cwd()

interface Check {
  name: string
  check: () => boolean | Promise<boolean>
  fix?: string
}

const has = (path: string) => existsSync(join(ROOT, path))

const OLDEST_NODE = 22

const isNodeNewEnough = () =>
  Number.parseInt(process.versions.node, 10) >= OLDEST_NODE

function isEnvironmentValid() {
  const { success, error } = coreEnvSchema.safeParse(process.env)
  if (error) {
    const issues = error.issues.map(
      ({ path, message }) => `${path.join('.')}: ${message}`
    )
    console.log(`  ${colors.dim(issues.join(', '))}`)
  }
  return success
}

function isBiomeConfigValid() {
  try {
    JSON.parse(readFileSync(join(ROOT, 'biome.json'), 'utf-8'))
    return true
  } catch {
    return false
  }
}

const checks: Check[] = [
  {
    name: 'Node.js version >= 22',
    check: isNodeNewEnough,
    fix: 'Install Node.js 22+ from https://nodejs.org or use nvm/fnm',
  },
  {
    name: 'Bun installed',
    check: () => typeof Bun !== 'undefined',
    fix: 'Install Bun: curl -fsSL https://bun.sh/install | bash',
  },
  {
    name: 'Dependencies installed',
    check: () => has('node_modules'),
    fix: 'Run: bun install',
  },
  {
    name: 'Environment file exists',
    check: () => has('.env.local') || has('.env'),
    fix: 'Copy .env.example to .env.local and fill in values',
  },
  {
    name: 'Environment variables valid',
    check: isEnvironmentValid,
    fix: 'Check .env.local for invalid values (e.g., NEXT_PUBLIC_BASE_URL must be a valid URL)',
  },
  {
    name: 'TypeScript config exists',
    check: () => has('tsconfig.json'),
    fix: 'Ensure tsconfig.json exists in project root',
  },
  {
    name: 'Next.js config valid',
    check: () => has('next.config.ts') || has('next.config.js'),
    fix: 'Ensure next.config.ts exists',
  },
  {
    name: 'Biome config valid',
    check: isBiomeConfigValid,
    fix: 'Check biome.json for syntax errors',
  },
  {
    name: 'Generated styles exist',
    check: () => has('lib/styles/css/tailwind.css'),
    fix: 'Run: bun run setup:styles',
  },
  {
    name: 'AGENTS.md exists',
    check: () => has('AGENTS.md'),
    fix: 'Create AGENTS.md in project root',
  },
  {
    name: 'COMPONENTS.md exists',
    check: () => has('COMPONENTS.md'),
    fix: 'Create COMPONENTS.md in project root',
  },
  {
    name: 'PATTERNS.md exists',
    check: () => has('PATTERNS.md'),
    fix: 'Create PATTERNS.md in project root',
  },
  {
    name: 'Public fonts directory exists',
    check: () => has('public/fonts'),
    fix: 'Add fonts to public/fonts/ directory',
  },
  {
    name: 'Git hooks installed (lefthook)',
    check: () => has('.git/hooks/pre-commit'),
    fix: 'Run: bunx lefthook install',
  },
]

const report = new Report()

async function examine({ name, check, fix }: Check) {
  try {
    if (await check()) report.pass(name)
    else report.fail(name, fix)
  } catch {
    report.doubt(name)
  }
}

async function runDoctor() {
  console.log('\n🩺 Satus Doctor\n')
  console.log(colors.dim('Checking your development environment...\n'))

  for (const check of checks) await examine(check)

  console.log('')
  report.finish('Your environment is ready.', 'doctor')
}

runDoctor()

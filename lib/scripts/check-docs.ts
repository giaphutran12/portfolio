#!/usr/bin/env bun

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { colors, Report } from './utils'

const ROOT = process.cwd()
const DOCS = ['COMPONENTS.md', 'AGENTS.md', 'PATTERNS.md']

const report = new Report()

const namesIn = (dir: string): string[] => {
  const abs = join(ROOT, dir)
  return existsSync(abs) ? readdirSync(abs).sort() : []
}

const isComponentDir = (path: string) =>
  statSync(path).isDirectory() && existsSync(join(path, 'index.tsx'))

const listComponentDirs = (dir: string) =>
  namesIn(dir).filter((name) => isComponentDir(join(ROOT, dir, name)))

const listModules = (dir: string, extension: string, skipped: string[] = []) =>
  namesIn(dir)
    .filter((name) => name.endsWith(extension))
    .filter((name) => !skipped.some((ending) => name.endsWith(ending)))
    .map((name) => name.replace(/\.(tsx?|js)$/, ''))

function hasExport(path: string): boolean {
  try {
    return /\bexport\b/.test(readFileSync(path, 'utf-8'))
  } catch {
    return false
  }
}

function readDoc(name: string): string {
  const path = join(ROOT, name)
  if (!existsSync(path)) {
    report.fail(`${name} missing`, `Create ${name} in project root`)
    return ''
  }

  const content = readFileSync(path, 'utf-8').trim()
  if (content) report.pass(`${name} exists`)
  else report.fail(`${name} is empty`, `Add content to ${name}`)
  return content
}

function checkListed(
  kind: string,
  importRoot: string,
  names: string[],
  catalogue: string
) {
  const missing = names
    .map((name) => `${importRoot}/${name}`)
    .filter((path) => !catalogue.includes(path))

  if (missing.length === 0) {
    report.pass(`All ${names.length} ${kind} listed in COMPONENTS.md`)
  }
  for (const path of missing) {
    report.fail(
      `Missing from COMPONENTS.md: ${path}`,
      'Add entry to COMPONENTS.md'
    )
  }
}

function checkExports(uiComponents: string[]) {
  const silent = uiComponents.filter(
    (name) => !hasExport(join(ROOT, 'components/ui', name, 'index.tsx'))
  )

  if (silent.length === 0) {
    report.pass('All UI component index files have exports')
  }
  for (const name of silent) {
    report.fail(
      `No exports found in @/components/ui/${name}/index.tsx`,
      'Add at least one export statement'
    )
  }
}

function checkCatalogue(catalogue: string) {
  const uiComponents = listComponentDirs('components/ui')
  const lists: [kind: string, importRoot: string, names: string[]][] = [
    ['UI components', '@/components/ui', uiComponents],
    [
      'layout components',
      '@/components/layout',
      listComponentDirs('components/layout'),
    ],
    [
      'effect components',
      '@/components/effects',
      listModules('components/effects', '.tsx'),
    ],
    [
      'hooks',
      '@/hooks',
      listModules('lib/hooks', '.ts', ['.test.ts', '.d.ts', 'index.ts']),
    ],
    [
      'utility modules',
      '@/utils',
      listModules('lib/utils', '.ts', ['.test.ts', '.d.ts']),
    ],
  ]

  for (const [kind, importRoot, names] of lists) {
    checkListed(kind, importRoot, names, catalogue)
  }
  checkExports(uiComponents)
}

function run() {
  console.log('\n📋 Satus Docs Check\n')
  console.log(colors.dim('Checking documentation freshness...\n'))

  const [catalogue] = DOCS.map(readDoc)
  if (catalogue) {
    checkCatalogue(catalogue)
    console.log('')
  } else {
    console.log(
      `\n${colors.yellow('!')} Skipping completeness checks (COMPONENTS.md not available)\n`
    )
  }
  report.finish('Documentation is up to date.', 'docs:check')
}

run()

import { describe, expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const KOI = import.meta.dir
const GLOSSARY = join(KOI, '../../../docs/dragon-glossary.md')

const FOLDERS_FROM_FIRST_TO_LAST = [
  'shared',
  'motion',
  'body',
  'page-parts',
  'drawing',
  'water',
  'swimming',
  'eating',
  'flying',
  'dancing',
  'falling',
  'world',
  'page',
]

const isSource = (file: string) =>
  /\.tsx?$/.test(file) && !file.endsWith('.test.ts')

const sourcesIn = (folder: string): string[] =>
  readdirSync(join(KOI, folder), { recursive: true })
    .map(String)
    .filter(isSource)
    .map((file) => join(folder, file))

const importedFolders = (file: string): string[] =>
  [
    ...readFileSync(join(KOI, file), 'utf8').matchAll(
      /@\/components\/effects\/koi\/([\w-]+)\//g
    ),
  ].map(([, folder]) => folder ?? '')

function retiredTypes(): string[] {
  const rows = readFileSync(GLOSSARY, 'utf8').split('\n')
  return rows
    .filter((row) => row.startsWith('| `'))
    .flatMap((row) => (row.split('|')[3] ?? '').split(','))
    .map((cell) => cell.trim().match(/^`([A-Z]\w+)`$/)?.[1])
    .filter((name) => name !== undefined)
}

describe('the map of the dragon code', () => {
  test.each(
    FOLDERS_FROM_FIRST_TO_LAST
  )('%s imports no folder that comes after it', (folder) => {
    const place = FOLDERS_FROM_FIRST_TO_LAST.indexOf(folder)
    const allowed = FOLDERS_FROM_FIRST_TO_LAST.slice(0, place + 1)
    const wrong = sourcesIn(folder).flatMap((file) =>
      importedFolders(file)
        .filter((imported) => !allowed.includes(imported))
        .map((imported) => `${file} imports ${imported}/`)
    )
    expect(wrong).toEqual([])
  })

  test('no retired type is declared again', () => {
    const retired = retiredTypes()
    expect(retired).toContain('Figure')
    const declared = FOLDERS_FROM_FIRST_TO_LAST.flatMap(sourcesIn).flatMap(
      (file) =>
        [
          ...readFileSync(join(KOI, file), 'utf8').matchAll(
            /\b(?:class|interface|type) (\w+)/g
          ),
        ]
          .filter(([, name]) => retired.includes(name ?? ''))
          .map(([, name]) => `${file} declares ${name}`)
    )
    expect(declared).toEqual([])
  })
})

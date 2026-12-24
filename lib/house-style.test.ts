import { expect, test } from 'bun:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'

const ROOT = join(import.meta.dir, '..')
const FOLDERS = ['app', 'components', 'lib']
const TOOL_DIRECTIVE =
  /biome-ignore|eslint-|@ts-|__PURE__|turbopackIgnore|^\/\/\/\s*</
const BLOCK_COMMENT = /\/\*[\s\S]*?\*\//g
const SHADER = /gl_|#version|\bvec[234]\b/
const SHADER_COMMENT = /\/\*[\s\S]*?\*\/|\/\/[^\n]*/g
const LONGEST_FUNCTION = 36
const STILL_LONG = [
  'components/effects/animated-gradient/webgl.tsx: useMaterial',
  'components/effects/progress-text/index.tsx: ProgressText',
  'components/layout/header/index.tsx: Header',
  'components/sections/contact/index.tsx: Contact',
  'components/ui/demo-clip/index.tsx: Player',
  'components/ui/dropdown/index.tsx: Dropdown',
  'components/ui/fold/index.tsx: Fold',
  'components/ui/link/index.tsx: Link',
  'components/ui/marquee/index.tsx: Marquee',
  'components/ui/select/index.tsx: Select',
  'lib/hooks/use-scroll-trigger.ts: useScrollTrigger',
  'lib/hooks/use-transform.tsx: TransformProvider',
  'lib/webgl/components/global-canvas/index.tsx: GlobalCanvas',
  'lib/webgl/utils/fluid/fluid-sim.ts: Fluid',
]

const sourcesIn = (folder: string): string[] =>
  readdirSync(join(ROOT, folder), { recursive: true })
    .map((file) => join(folder, String(file)))
    .filter((file) => /\.(tsx?|css)$/.test(file))

const commentsBefore = (text: string, node: ts.Node) => [
  ...(ts.getTrailingCommentRanges(text, node.pos) ?? []),
  ...(ts.getLeadingCommentRanges(text, node.pos) ?? []),
]

const readFile = (file: string) => readFileSync(join(ROOT, file), 'utf8')

const parse = (file: string, text: string) =>
  ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  )

function commentsInCode(file: string, text: string): string[] {
  const source = parse(file, text)
  const found = new Map<number, string>()
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node)) return
    const isText = ts.isTemplateLiteralToken(node)
    if (isText && SHADER.test(node.text)) {
      for (const { 0: comment, index } of node.text.matchAll(SHADER_COMMENT)) {
        found.set(node.pos + index, comment)
      }
    }
    for (const { pos, end } of commentsBefore(text, node)) {
      if (end <= node.getStart(source)) found.set(pos, text.slice(pos, end))
    }
    for (const child of node.getChildren(source)) visit(child)
  }
  visit(source)
  return [...found.values()]
}

const commentsIn = (file: string): string[] => {
  const text = readFile(file)
  const comments = file.endsWith('.css')
    ? (text.match(BLOCK_COMMENT) ?? [])
    : commentsInCode(file, text)
  return comments
    .filter((comment) => !TOOL_DIRECTIVE.test(comment))
    .map((comment) => `${file}: ${comment.slice(0, 80)}`)
}

function nameOf(node: ts.SignatureDeclaration): string | undefined {
  if (ts.isConstructorDeclaration(node)) return node.parent.name?.getText()
  if (node.name) return node.name.getText()
  const { parent } = node
  return ts.isVariableDeclaration(parent) || ts.isPropertyAssignment(parent)
    ? parent.name.getText()
    : undefined
}

function linesInside(source: ts.SourceFile, body: ts.Node): number {
  if (!ts.isBlock(body)) return 1
  const lineAt = (at: number) => source.getLineAndCharacterOfPosition(at).line
  return lineAt(body.end) - lineAt(body.getStart()) - 1
}

function longFunctionsIn(file: string): string[] {
  const source = parse(file, readFile(file))
  const found: string[] = []
  const visit = (node: ts.Node) => {
    if (ts.isFunctionLike(node) && 'body' in node && node.body) {
      const name = nameOf(node)
      const isLong =
        linesInside(source, node.body as ts.Node) > LONGEST_FUNCTION
      if (name && isLong) found.push(`${file}: ${name}`)
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return found
}

const isShippedCode = (file: string) =>
  /\.tsx?$/.test(file) && !/\.(test|d)\.tsx?$/.test(file)

test('the code is the truth, so it carries no comments', () => {
  expect(FOLDERS.flatMap(sourcesIn).flatMap(commentsIn)).toEqual([])
}, 60_000)

test('a function fits in one look, and the list of long ones only shrinks', () => {
  const long = FOLDERS.flatMap(sourcesIn)
    .filter(isShippedCode)
    .flatMap(longFunctionsIn)
  expect(long.toSorted()).toEqual(STILL_LONG)
}, 60_000)

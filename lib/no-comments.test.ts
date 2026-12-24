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

const sourcesIn = (folder: string): string[] =>
  readdirSync(join(ROOT, folder), { recursive: true })
    .map((file) => join(folder, String(file)))
    .filter((file) => /\.(tsx?|css)$/.test(file))

const commentsBefore = (text: string, node: ts.Node) => [
  ...(ts.getTrailingCommentRanges(text, node.pos) ?? []),
  ...(ts.getLeadingCommentRanges(text, node.pos) ?? []),
]

function commentsInCode(file: string, text: string): string[] {
  const kind = file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  const source = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    kind
  )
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
  const text = readFileSync(join(ROOT, file), 'utf8')
  const comments = file.endsWith('.css')
    ? (text.match(BLOCK_COMMENT) ?? [])
    : commentsInCode(file, text)
  return comments
    .filter((comment) => !TOOL_DIRECTIVE.test(comment))
    .map((comment) => `${file}: ${comment.slice(0, 80)}`)
}

test('the code is the truth, so it carries no comments', () => {
  expect(FOLDERS.flatMap(sourcesIn).flatMap(commentsIn)).toEqual([])
}, 60_000)

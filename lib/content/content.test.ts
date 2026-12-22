import { describe, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { mediaFor } from './demos'
import * as content from './portfolio'
import {
  employers,
  leadProjects,
  moreProjects,
  type Project,
  person,
  smallBuilds,
} from './portfolio'
import { parseRichText } from './rich-text'

const everyProject = [...leadProjects, ...moreProjects, ...smallBuilds]

const DEMO_SLUGS = [
  'tower',
  'rizzcode',
  'rift-ledger',
  'x-recommendation-algorithm',
  'pencil-tutor',
  'predict-trump',
  'lovable-clone',
  'image-style-transfer',
  'notioncode',
  'viet-bike-scout',
  'self-improving-prompt',
  'ai-customer-support',
  'autoresearch-macos',
  'stocktwits-clone',
]

describe('demo clips', () => {
  test('every agreed slug has its clip and poster path', () => {
    const paths = everyProject.flatMap(({ demo }) => (demo ? [demo] : []))
    expect(paths.map((demo) => demo.video).sort()).toEqual(
      DEMO_SLUGS.map((slug) => `/demos/${slug}.mp4`).sort()
    )
    expect(paths.map((demo) => demo.poster).sort()).toEqual(
      DEMO_SLUGS.map((slug) => `/demos/${slug}.avif`).sort()
    )
  })

  const rizzcode = leadProjects[1] as Project
  const notioncode = smallBuilds[0] as Project

  test('a missing clip leaves the current picture', () => {
    expect(mediaFor(rizzcode, () => false)).toEqual({
      alt: rizzcode.pictureAlt as string,
      hasSound: false,
      poster: '/project-pic/posters/rizzcode.avif',
    })
  })

  test('a project with neither clip nor picture shows no media', () => {
    const lifemate = moreProjects.find(({ slug }) => slug === 'lifemate')
    expect(mediaFor(lifemate as Project, () => true)).toBeNull()
  })

  test('his own film plays until a new clip arrives', () => {
    const algorithm = leadProjects[2] as Project
    const onlyFilms = (path: string) => path.startsWith('/films/')
    expect(mediaFor(algorithm, onlyFilms)).toMatchObject({
      video: '/films/x-recommendation-algorithm.mp4',
      hasSound: true,
    })
    expect(mediaFor(algorithm, () => true)).toMatchObject({
      video: '/demos/x-recommendation-algorithm.mp4',
      hasSound: false,
    })
  })

  test('every film is in the repo with its poster', () => {
    for (const { film } of everyProject) {
      if (!film) continue
      expect(existsSync(join('public', film.video))).toBe(true)
      expect(existsSync(join('public', film.poster))).toBe(true)
    }
  })

  test('dropped files take over', () => {
    expect(mediaFor(notioncode, () => true)).toMatchObject({
      video: '/demos/notioncode.mp4',
      poster: '/demos/notioncode.avif',
    })
  })

  test('every current picture is in the repo', () => {
    for (const project of everyProject) {
      if (!project.currentPicture) continue
      expect(existsSync(join('public', project.currentPicture))).toBe(true)
    }
  })
})

describe('text', () => {
  test('rich text splits bold and links', () => {
    expect(parseRichText('Cut **79%** via [BigSet](https://a.b/c).')).toEqual([
      { text: 'Cut ' },
      { text: '79%', strong: true },
      { text: ' via ' },
      { text: 'BigSet', href: 'https://a.b/c' },
      { text: '.' },
    ])
  })

  test('the copy has no em dashes', () => {
    expect(JSON.stringify(content)).not.toContain('—')
  })
})

describe('where Edward works', () => {
  const everything = JSON.stringify(content)

  test('TinyFish is past, and only dated 2026', () => {
    const tinyfish = employers.find(({ company }) => company === 'TinyFish')
    expect(tinyfish?.roles).toHaveLength(1)
    expect(tinyfish?.roles[0]).toMatchObject({
      title: 'Software Engineering Intern',
      dates: '2026',
    })
    expect(person.before).toBe('Previously an intern at TinyFish.')
  })

  test('both BLI jobs sit under one heading, with the client named', () => {
    const bli = employers.filter(
      ({ company }) => company === 'Build Launch Iterate'
    )
    expect(bli).toHaveLength(1)
    expect(bli[0]?.roles.map(({ dates }) => dates)).toEqual([
      'Apr 2026 to Present',
      'Aug 2025 to Jan 2026',
    ])
    expect(bli[0]?.roles[0]?.client?.label).toBe('Blue Pearl Mortgage')
  })

  test('retired wording is gone', () => {
    expect(everything).not.toMatch(
      /Intern at TinyFish\.|I intern at|engineer at Blue Pearl|built it at Blue Pearl/
    )
  })
})

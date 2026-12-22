import { describe, expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { getFallbackAnswer, SYSTEM_PROMPT } from './chat-facts'
import { mediaFor } from './demos'
import {
  jobs,
  leadProjects,
  moreProjects,
  type Project,
  smallBuilds,
} from './portfolio'
import { parseRichText, toPlainText } from './rich-text'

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
      poster: '/project-pic/posters/rizzcode.avif',
    })
  })

  test('a project with neither clip nor picture shows no media', () => {
    expect(mediaFor(notioncode, () => false)).toBeNull()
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
    expect(JSON.stringify([everyProject, jobs])).not.toContain('—')
  })
})

describe('chat facts', () => {
  test('the prompt carries every job and project, and no retired claims', () => {
    for (const job of jobs) expect(SYSTEM_PROMPT).toContain(job.company)
    for (const project of everyProject) {
      expect(SYSTEM_PROMPT).toContain(project.name)
      expect(SYSTEM_PROMPT).toContain(toPlainText(project.summary))
    }
    expect(SYSTEM_PROMPT).not.toMatch(/SFU|Headstarter|Salesforce|\+42%/)
  })

  test('fallback answers come from the content', () => {
    expect(getFallbackAnswer('What is Tower?')).toContain('Linear, Slack')
    expect(getFallbackAnswer('What did you build at TinyFish?')).toContain(
      'OpenClaw'
    )
    expect(getFallbackAnswer('Tell me about X Rec Algo')).toContain('5-stage')
    expect(getFallbackAnswer('How can I contact you?')).toContain('LinkedIn')
  })
})

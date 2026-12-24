import { describe, expect, test } from 'bun:test'
import { publicFacts } from './about-edward'
import { notes, pickNotes } from './knowledge'

const found = (question: string) => pickNotes(question).map(({ id }) => id)

describe('what Edward said in public', () => {
  test('every fact names the post it comes from', () => {
    for (const { posts } of publicFacts) {
      expect(posts.length).toBeGreaterThan(0)
      for (const { id } of posts) expect(id).toMatch(/^\d{19}$/)
    }
  })

  test('no two notes share an id, and none has an em dash', () => {
    expect(new Set(notes.map(({ id }) => id)).size).toBe(notes.length)
    expect(JSON.stringify(publicFacts)).not.toContain('—')
  })

  test.each([
    ['How did he start coding?', 'how-he-started'],
    ['How did he get his job at BLI?', 'first-job'],
    ['Did he work anywhere before software?', 'before-software'],
    ['What is Rustify?', 'rustify'],
    ['Does he play video games?', 'league'],
    ['Where does he like to work, an office or a cafe?', 'where-he-works'],
    ['Has he built a robot?', 'mira'],
    ['Why did he build RizzCode?', 'why-rizzcode'],
    ['Has he spoken on stage?', 'first-talk'],
    ['What advice does he have for beginners?', 'his-lessons'],
    ['What did Muay Thai teach him?', 'muay-thai'],
    ['Does he write his LinkedIn posts with AI?', 'his-posts'],
    ['What has he done recently?', 'content-machine-win'],
    ['Has he been to a live MMA fight?', 'fight-team'],
    ['Is he religious?', 'faith'],
    ['What does Ave Christus Rex mean?', 'faith'],
    ['When did he move back to Vietnam?', 'back-in-vietnam'],
    ['How old is he?', 'age'],
    ['What does he look for when he hires?', 'gamers-as-engineers'],
    ['What is PortPal and why did he build it?', 'portpal'],
    ['Did he ever get dengue?', 'dengue'],
  ])('%s', (question, id) => {
    expect(found(question)).toContain(id)
  })

  test('the old questions still find their own notes first', () => {
    expect(found('What is Tower?')[0]).toBe('tower')
    expect(found('What is RizzCode?')).toContain('rizzcode')
    expect(found('Where does he work now?')).toContain('Build Launch Iterate')
    expect(found('Did he work at TinyFish?')).toContain('TinyFish')
  })
})

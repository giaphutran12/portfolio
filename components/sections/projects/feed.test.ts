import { describe, expect, test } from 'bun:test'
import { KEPT, placesOf } from './feed-places'
import { type Post, posts } from './feed-posts'

/** Pixels in the wide column, worked out from the CSS sum. */
function pixels(sum: string): number {
  const [rows, wide, , pictures] = [
    ...sum.matchAll(/(-?\d+) \* (?:var|\()/g),
  ].map((match) => Number(match[1])) as [number, number, number, number]
  return rows * 77 + wide * 20 + pictures * 272
}

const heightOf = (post: Post) =>
  77 + post.lines[0] * 20 + (post.picture ? 272 : 0)

function expectNoGaps(
  list: readonly Post[],
  place: '--arrives' | '--filtered' | '--ranked'
) {
  for (const [index, post] of list.entries()) {
    const next = list[index + 1]
    if (!next) continue
    expect(pixels(placesOf(next)[place]) - pixels(placesOf(post)[place])).toBe(
      heightOf(post)
    )
  }
}

const stays = posts.filter((post) => !post.filtered)
const ranked = stays.toSorted((a, b) => (a.rank ?? 0) - (b.rank ?? 0))

describe('the feed', () => {
  test('uses handles that nobody can have, X stops at 15 characters', () => {
    for (const { handle } of posts) expect(handle.length).toBeGreaterThan(15)
    expect(new Set(posts.map(({ handle }) => handle)).size).toBe(posts.length)
  })

  test('ranks every post that the filters keep, once', () => {
    expect(ranked.map(({ rank }) => rank)).toEqual(
      ranked.map((_, index) => index + 1)
    )
    expect(ranked.length).toBeGreaterThan(KEPT)
  })

  test('leaves no gap and no overlap on arrival, after the filters and at the end', () => {
    expectNoGaps(posts, '--arrives')
    expectNoGaps(stays, '--filtered')
    expectNoGaps(ranked, '--ranked')
    expect(pixels(placesOf(ranked[0] as Post)['--ranked'])).toBe(0)
  })
})

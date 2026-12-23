import { type Post, posts } from './feed-posts'

/** How many posts run past the top before the filters start. */
const RUN_PAST = 6
/** What the last stage keeps. */
export const KEPT = 9

/** A height counted in parts, because the parts differ on a phone. */
interface Stack {
  rows: number
  wide: number
  narrow: number
  pictures: number
}

const NOTHING: Stack = { rows: 0, wide: 0, narrow: 0, pictures: 0 }

function above(post: Post, list: readonly Post[]): Stack {
  const before = list.slice(0, Math.max(0, list.indexOf(post)))
  return before.reduce(
    (sum, { lines, picture }) => ({
      rows: sum.rows + 1,
      wide: sum.wide + lines[0],
      narrow: sum.narrow + lines[1],
      pictures: sum.pictures + (picture ? 1 : 0),
    }),
    NOTHING
  )
}

function height(stack: Stack, less: Stack = NOTHING): string {
  const rows = stack.rows - less.rows
  const wide = stack.wide - less.wide
  const narrow = stack.narrow - less.narrow
  const pictures = stack.pictures - less.pictures
  return `calc(${rows} * var(--row) + (${wide} * var(--is-wide) + ${narrow} * (1 - var(--is-wide))) * var(--line) + ${pictures} * var(--picture))`
}

const stepOf = (post: Post) => post.filtered?.step ?? 3
const ranked = posts
  .filter((post) => post.rank !== undefined)
  .toSorted((a, b) => (a.rank ?? 0) - (b.rank ?? 0))
const afterFirst = posts.filter((post) => stepOf(post) > 1)
const afterSecond = posts.filter((post) => stepOf(post) > 2)
const run = above(posts[RUN_PAST] as Post, posts)

/** Where a post stands: on arrival, run past, after each round of filters, ranked. */
export function placesOf(post: Post) {
  const start = above(post, posts)
  return {
    '--arrives': height(start),
    '--passed': height(start, run),
    '--thinned': height(
      stepOf(post) > 1 ? above(post, afterFirst) : start,
      run
    ),
    '--filtered': height(
      stepOf(post) > 2
        ? above(post, afterSecond)
        : above(post, stepOf(post) > 1 ? afterFirst : posts),
      run
    ),
    '--ranked': height(
      post.rank === undefined ? start : above(post, ranked),
      post.rank === undefined ? run : NOTHING
    ),
    '--front': post.rank === undefined ? 0 : posts.length - post.rank,
  }
}

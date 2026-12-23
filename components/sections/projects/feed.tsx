import cn from 'clsx'
import type { CSSProperties } from 'react'
import s from './feed.module.css'
import { Avatar, Icon, Picture } from './feed-art'
import { KEPT, placesOf } from './feed-places'
import { type Post, posts } from './feed-posts'

const STAGES = [
  'Retrieval',
  'Hydration',
  'Filtering',
  'Scoring',
  'Selection',
] as const

function FeedPost({ post }: { post: Post }) {
  const [replies, reposts, likes, views] = post.counts
  const style = {
    ...placesOf(post),
    '--wide-lines': post.lines[0],
    '--narrow-lines': post.lines[1],
  } as CSSProperties

  return (
    <li
      className={cn(
        s.place,
        post.filtered && s.isFiltered,
        (post.rank ?? 0) > KEPT && s.isBelowTheCut
      )}
      data-step={post.filtered?.step}
      style={style}
    >
      <div className={s.post}>
        <span className={s.avatar}>
          <Avatar look={post.avatar} />
        </span>
        <div className={s.body}>
          <p className={s.author}>
            <b>{post.name}</b>
            {post.isVerified && (
              <svg className={s.badge} viewBox="0 0 24 24" aria-hidden="true">
                <path d="m12 1 3 2.3 3.7-.2 1.2 3.5 3 2.2L21.8 12l1.1 3.2-3 2.2-1.2 3.5-3.7-.2L12 23l-3-2.3-3.7.2-1.2-3.5-3-2.2L2.2 12 1.1 8.8l3-2.2 1.2-3.5 3.7.2Z" />
                <path d="m7.5 12.3 3 3 6-6.3" />
              </svg>
            )}
            <span className={s.handle}>@{post.handle}</span>
            <span className={s.time}>· {post.time}</span>
          </p>
          <p className={s.words}>{post.text}</p>
          {post.picture && (
            <div className={s.picture}>
              <Picture of={post.picture} />
            </div>
          )}
          <p className={s.actions}>
            <span>
              <Icon name="reply" />
              {replies}
            </span>
            <span>
              <Icon name="repost" />
              {reposts}
            </span>
            <span className={cn(post.isLiked && s.isLiked)}>
              <Icon name="like" />
              {likes}
            </span>
            <span>
              <Icon name="views" />
              {views}
            </span>
            <span className={s.last}>
              <Icon name="save" />
              <Icon name="share" />
            </span>
          </p>
        </div>
        {post.filtered && <span className={s.why}>{post.filtered.why}</span>}
      </div>
    </li>
  )
}

/**
 * A timeline that ranks itself while the page scrolls. The text beside it says
 * the same, so screen readers skip the invented posts.
 */
export function Feed() {
  return (
    <div className={s.track}>
      <div className={s.stage} aria-hidden="true">
        <ol className={s.stages}>
          <li>50K tweets</li>
          {STAGES.map((stage) => (
            <li key={stage}>{stage}</li>
          ))}
          <li>50 for you</li>
        </ol>
        <div className={s.column} data-floats="">
          <div className={s.tabs}>
            <span className={s.isOpen}>For you</span>
            <span>Following</span>
          </div>
          <ul className={s.posts}>
            {posts.map((post) => (
              <FeedPost key={post.handle} post={post} />
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}

import cn from 'clsx'
import type { CSSProperties } from 'react'
import s from './feed.module.css'
import { Avatar, Icon, type IconName, Picture } from './feed-art'
import { KEPT, placesOf } from './feed-places'
import { type Post, posts } from './feed-posts'

const STAGES = [
  'Retrieval',
  'Hydration',
  'Filtering',
  'Scoring',
  'Selection',
] as const

function VerifiedBadge() {
  return (
    <svg className={s.badge} viewBox="0 0 24 24" aria-hidden="true">
      <path d="m12 1 3 2.3 3.7-.2 1.2 3.5 3 2.2L21.8 12l1.1 3.2-3 2.2-1.2 3.5-3.7-.2L12 23l-3-2.3-3.7.2-1.2-3.5-3-2.2L2.2 12 1.1 8.8l3-2.2 1.2-3.5 3.7.2Z" />
      <path d="m7.5 12.3 3 3 6-6.3" />
    </svg>
  )
}

function Author({ post }: { post: Post }) {
  return (
    <p className={s.author}>
      <b>{post.name}</b>
      {post.isVerified && <VerifiedBadge />}
      <span className={s.handle}>@{post.handle}</span>
      <span className={s.time}>· {post.time}</span>
    </p>
  )
}

interface CountProps {
  icon: IconName
  count: string
  className?: string
}

function Count({ icon, count, className }: CountProps) {
  return (
    <span className={className}>
      <Icon name={icon} />
      {count}
    </span>
  )
}

function Actions({ post }: { post: Post }) {
  const [replies, reposts, likes, views] = post.counts
  return (
    <p className={s.actions}>
      <Count icon="reply" count={replies} />
      <Count icon="repost" count={reposts} />
      <Count
        icon="like"
        count={likes}
        className={cn(post.isLiked && s.isLiked)}
      />
      <Count icon="views" count={views} />
      <span className={s.last}>
        <Icon name="save" />
        <Icon name="share" />
      </span>
    </p>
  )
}

function FeedPost({ post }: { post: Post }) {
  const { filtered, lines, rank = 0 } = post
  const isBelowTheCut = rank > KEPT
  const style = {
    ...placesOf(post),
    '--wide-lines': lines[0],
    '--narrow-lines': lines[1],
  } as CSSProperties

  return (
    <li
      className={cn(
        s.place,
        filtered && s.isFiltered,
        isBelowTheCut && s.isBelowTheCut
      )}
      data-step={filtered?.step}
      style={style}
    >
      <div className={s.post}>
        <span className={s.avatar}>
          <Avatar look={post.avatar} />
        </span>
        <div className={s.body}>
          <Author post={post} />
          <p className={s.words}>{post.text}</p>
          {post.picture && (
            <div className={s.picture}>
              <Picture of={post.picture} />
            </div>
          )}
          <Actions post={post} />
        </div>
        {filtered && <span className={s.why}>{filtered.why}</span>}
      </div>
    </li>
  )
}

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

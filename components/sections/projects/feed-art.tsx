import type { AvatarLook, Post } from './feed-posts'

const ICONS = {
  reply:
    'M1.8 10c0-4.4 3.6-8 8-8h4.3a8.1 8.1 0 0 1 4 15.2L10 21.7V18h-.1A8 8 0 0 1 1.8 10Z',
  repost:
    'M4.5 4 1 7.5M4.5 4 8 7.5M4.5 4v12a2 2 0 0 0 2 2H13M19.5 20l3.5-3.5M19.5 20 16 16.5M19.5 20V8a2 2 0 0 0-2-2H11',
  like: 'M12 20.5C5.5 16.6 2.5 13 2.5 9.2 2.5 6.3 4.7 4 7.4 4 9.3 4 11 5 12 6.7 13 5 14.7 4 16.6 4c2.7 0 4.9 2.3 4.9 5.2 0 3.8-3 7.4-9.5 11.3Z',
  views: 'M4 21v-7M9.3 21V3M14.7 21V9M20 21V6',
  save: 'M5 3.5h14V21l-7-5-7 5Z',
  share: 'M12 15V3m0 0L7 8m5-5 5 5M4 14v5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5',
} as const

export type IconName = keyof typeof ICONS

export function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  )
}

function Figure({ shape, front, extra = '#111' }: AvatarLook) {
  if (shape === 'person') {
    return (
      <>
        <path d="M4 40c0-9 7-13 16-13s16 4 16 13Z" fill={extra} />
        <circle cx="20" cy="18" r="8.5" fill={front} />
        <path
          d="M10.5 18C9 7 16 6 20 6s11 1 9.5 12c-2-5-5-6-9.5-6s-7.5 1-9.5 6Z"
          fill={extra}
        />
      </>
    )
  }
  if (shape === 'cat') {
    return (
      <g fill={front}>
        <path d="m9 21 1-13 8 6h4l8-6 1 13c0 7-5 11-11 11S9 28 9 21Z" />
        <g fill="#111">
          <circle cx="15.5" cy="21" r="1.7" />
          <circle cx="24.5" cy="21" r="1.7" />
          <path d="m18.5 25 1.5 1.6 1.5-1.6Z" />
        </g>
      </g>
    )
  }
  if (shape === 'sun') {
    return (
      <g fill={front} stroke={front} strokeWidth="2.6" strokeLinecap="round">
        <circle cx="20" cy="20" r="6.5" />
        <path d="M20 6v4m0 20v4M6 20h4m20 0h4M10 10l3 3m14 14 3 3m0-20-3 3M13 27l-3 3" />
      </g>
    )
  }
  if (shape === 'leaf') {
    return (
      <>
        <path d="M9 31C7 15 17 8 32 8c1 15-6 25-23 23Z" fill={front} />
        <path d="M7 34 24 16" stroke="#0b3d24" strokeWidth="2" fill="none" />
      </>
    )
  }
  if (shape === 'mug') {
    return (
      <g fill="none" stroke={front} strokeWidth="2.6">
        <path d="M10 16h16v10a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6Z" fill={front} />
        <path d="M26 19h2a4 4 0 0 1 0 8h-2M15 7c-2 2 2 3 0 5m6-5c-2 2 2 3 0 5" />
      </g>
    )
  }
  if (shape === 'robot') {
    return (
      <g fill={front}>
        <rect x="9" y="13" width="22" height="17" rx="5" />
        <path d="M19 7h2v6h-2Z" />
        <circle cx="20" cy="7" r="2.5" />
        <g fill="#111">
          <circle cx="15.5" cy="20.5" r="2.2" />
          <circle cx="24.5" cy="20.5" r="2.2" />
          <path d="M15 25.5h10v1.6H15Z" />
        </g>
      </g>
    )
  }
  return (
    <>
      <circle cx="20" cy="20" r="8.5" fill={front} />
      <ellipse
        cx="20"
        cy="20"
        rx="15"
        ry="4.5"
        fill="none"
        stroke={front}
        strokeWidth="2"
        transform="rotate(-22 20 20)"
      />
    </>
  )
}

export function Avatar({ look }: { look: AvatarLook }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <rect width="40" height="40" fill={look.back} />
      <Figure {...look} />
    </svg>
  )
}

/** Two drawn photos: a loaf on a board, and a summit at dawn. */
export function Picture({ of }: { of: NonNullable<Post['picture']> }) {
  return (
    <svg
      viewBox="0 0 516 260"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      {of === 'loaf' ? (
        <>
          <rect width="516" height="260" fill="#33251c" />
          <circle cx="430" cy="40" r="190" fill="#4a3526" />
          <rect y="188" width="516" height="72" fill="#7b5233" />
          <rect x="70" y="186" width="376" height="20" rx="10" fill="#a9744a" />
          <path
            d="M104 188c-14-84 60-128 154-128s168 44 154 128Z"
            fill="#c77f3d"
          />
          <path
            d="M126 176c-4-66 58-98 132-98 60 0 112 20 128 60-34-36-78-46-128-46-66 0-120 26-132 84Z"
            fill="#e3a65e"
          />
          <g fill="none" stroke="#f6dcae" strokeWidth="9" strokeLinecap="round">
            <path d="M178 92c14 20 20 44 20 70M244 78c14 22 20 50 20 82M312 84c12 20 18 46 18 74" />
          </g>
        </>
      ) : (
        <>
          <rect width="516" height="260" fill="#f2b880" />
          <rect width="516" height="96" fill="#e98a6d" />
          <circle cx="352" cy="118" r="34" fill="#ffe9c9" />
          <path
            d="m0 186 92-74 62 44 98-104 88 96 60-40 116 82v80H0Z"
            fill="#8d6a7f"
          />
          <path d="m252 52 34 38-22-6-14 16-18-12-14 4Z" fill="#fff4e6" />
          <path d="m0 222 120-52 96 34 118-48 182 62v42H0Z" fill="#4e4a67" />
          <path d="M0 244c120-34 300-30 516-10v26H0Z" fill="#26263b" />
          <path d="m150 226 12-30 12 30Zm26 4 10-24 10 24Z" fill="#26263b" />
        </>
      )}
    </svg>
  )
}

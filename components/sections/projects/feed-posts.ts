/**
 * An invented timeline. No handle here can belong to anyone: X allows 15
 * characters after the @, and every one of these is longer.
 */
export interface Post {
  name: string
  handle: string
  time: string
  text: string
  /** Lines of text in the wide column and in the narrow one. */
  lines: readonly [wide: number, narrow: number]
  counts: readonly [
    replies: string,
    reposts: string,
    likes: string,
    views: string,
  ]
  avatar: AvatarLook
  isVerified?: boolean
  isLiked?: boolean
  picture?: 'loaf' | 'summit'
  /** Place in the final ranking. A post without one is filtered out. */
  rank?: number
  filtered?: { step: 1 | 2; why: string }
}

export interface AvatarLook {
  shape: 'person' | 'cat' | 'sun' | 'leaf' | 'mug' | 'robot' | 'planet'
  back: string
  front: string
  extra?: string
}

/** In the order they first arrive. */
export const posts: readonly Post[] = [
  {
    name: 'Night Bus Notes',
    handle: 'nightbus_notes_daily',
    time: '6h',
    text: 'The driver waited for someone running. The whole bus clapped.',
    lines: [1, 2],
    counts: ['41', '118', '2.9K', '61K'],
    avatar: {
      shape: 'person',
      back: '#23395b',
      front: '#e9b384',
      extra: '#1a1423',
    },
    rank: 9,
  },
  {
    name: 'Tiny Chess Club',
    handle: 'tinychessclub_talk',
    time: '3h',
    text: 'Lost in nine moves to a kid who was also eating a sandwich.',
    lines: [1, 2],
    counts: ['18', '22', '540', '11K'],
    avatar: { shape: 'cat', back: '#7a5c99', front: '#f2e8cf' },
    rank: 11,
  },
  {
    name: 'Slow Bread',
    handle: 'slowbread_kitchen',
    time: '2h',
    text: 'Day 41 of the starter. It finally doubled. I may have cheered.',
    lines: [1, 2],
    counts: ['64', '91', '3.4K', '72K'],
    avatar: { shape: 'sun', back: '#b5502b', front: '#ffd58a' },
    picture: 'loaf',
    isLiked: true,
    rank: 4,
  },
  {
    name: 'Weather Window',
    handle: 'weatherwindow_west',
    time: '8h',
    text: 'Fog until ten, then blue. Take the long way to work.',
    lines: [1, 2],
    counts: ['7', '30', '412', '9.8K'],
    avatar: { shape: 'planet', back: '#2a6f97', front: '#cfe8ef' },
    rank: 12,
  },
  {
    name: 'Plant Rescue',
    handle: 'plantrescue_at_home',
    time: '4h',
    text: 'The office fern has new leaves. She was never dead, only dramatic.',
    lines: [1, 2],
    counts: ['52', '140', '4.1K', '88K'],
    avatar: { shape: 'leaf', back: '#1f5f3f', front: '#b7e4a5' },
    rank: 7,
  },
  {
    name: 'Old Synths',
    handle: 'oldsynths_basement',
    time: '9h',
    text: 'Bought a keyboard with no manual. Every button is a surprise.',
    lines: [1, 2],
    counts: ['12', '16', '388', '8.2K'],
    avatar: { shape: 'robot', back: '#3d3d54', front: '#f4a259' },
    rank: 13,
  },
  {
    name: 'Learning to Code',
    handle: 'learning_to_code_v2',
    time: '1h',
    text: 'Four hours on one bug. A missing comma. I am going outside.',
    lines: [1, 2],
    counts: ['230', '310', '9.6K', '204K'],
    avatar: {
      shape: 'person',
      back: '#d98c5f',
      front: '#f3cfb3',
      extra: '#5a2a1b',
    },
    isVerified: true,
    rank: 3,
  },
  {
    name: 'MEGA PRIZE ZONE',
    handle: 'megaprizezone_now',
    time: '12m',
    text: 'GIVEAWAY! Follow, repost and tag nine friends to win a used toaster.',
    lines: [2, 2],
    counts: ['3', '1', '8', '940'],
    avatar: { shape: 'sun', back: '#d7263d', front: '#fff275' },
    filtered: { step: 1, why: 'Muted keyword' },
  },
  {
    name: 'Small Models',
    handle: 'smallmodels_report',
    time: '38m',
    text: 'You do not need a bigger model. Read a hundred of your own failures and write down what broke.',
    lines: [2, 3],
    counts: ['412', '2.1K', '18K', '1.1M'],
    avatar: { shape: 'robot', back: '#114b5f', front: '#88d498' },
    isVerified: true,
    isLiked: true,
    rank: 1,
  },
  {
    name: 'Small Models fan',
    handle: 'smallmodels_reposts',
    time: '31m',
    text: 'You do not need a bigger model. Read a hundred of your own failures and write down what broke.',
    lines: [2, 3],
    counts: ['0', '0', '4', '310'],
    avatar: { shape: 'robot', back: '#4a4a4a', front: '#bdbdbd' },
    filtered: { step: 1, why: 'Duplicate' },
  },
  {
    name: 'Garage Clearout',
    handle: 'garageclearout_no9',
    time: 'Nov 28',
    text: 'Last call for the blue couch. Pick up today, bring a friend.',
    lines: [1, 2],
    counts: ['5', '2', '19', '1.4K'],
    avatar: { shape: 'mug', back: '#5b4636', front: '#e6ccb2' },
    filtered: { step: 2, why: 'Older than 7 days' },
  },
  {
    name: 'Trail Diary',
    handle: 'traildiary_and_soup',
    time: '3h',
    text: 'Left at five in the morning for this. The soup helped.',
    lines: [1, 2],
    counts: ['88', '402', '12K', '310K'],
    avatar: {
      shape: 'person',
      back: '#6c8f7d',
      front: '#c98f66',
      extra: '#e4572e',
    },
    picture: 'summit',
    rank: 2,
  },
  {
    name: 'Ship It Friday',
    handle: 'shipitfriday_please',
    time: '5h',
    text: 'Deleted more code than I wrote this week. Best week so far.',
    lines: [1, 2],
    counts: ['140', '520', '7.7K', '166K'],
    avatar: { shape: 'cat', back: '#1b1b3a', front: '#f49d6e' },
    isVerified: true,
    rank: 5,
  },
  {
    name: 'Hot Take Horn',
    handle: 'hottakehorn_all_day',
    time: '20m',
    text: 'Nobody actually likes soup. Prove me wrong. You cannot.',
    lines: [1, 2],
    counts: ['902', '14', '33', '41K'],
    avatar: { shape: 'sun', back: '#6a040f', front: '#faa307' },
    filtered: { step: 2, why: 'Blocked author' },
  },
  {
    name: 'Library Cat',
    handle: 'librarycat_official9',
    time: '7h',
    text: 'I have sat on the book you need. This is a service.',
    lines: [1, 2],
    counts: ['310', '1.2K', '15K', '290K'],
    avatar: { shape: 'cat', back: '#c9ada7', front: '#22223b' },
    rank: 6,
  },
  {
    name: 'Dinner in Ten',
    handle: 'dinner_in_ten_minutes',
    time: '2h',
    text: 'Rice, egg, chili oil. You are done. Sit down.',
    lines: [1, 2],
    counts: ['37', '204', '5.2K', '97K'],
    avatar: { shape: 'mug', back: '#9b2226', front: '#f8edeb' },
    rank: 8,
  },
  {
    name: 'Quiet Maps',
    handle: 'quietmaps_and_roads',
    time: '11h',
    text: 'Every city has one street that only locals use. Do not post yours.',
    lines: [1, 2],
    counts: ['26', '48', '903', '17K'],
    avatar: { shape: 'planet', back: '#495867', front: '#fe5f55' },
    rank: 10,
  },
  {
    name: 'Practice Log',
    handle: 'practicelog_piano_a',
    time: '10h',
    text: 'Same eight bars, forty minutes. It almost sounds like music.',
    lines: [1, 2],
    counts: ['9', '11', '276', '6.1K'],
    avatar: {
      shape: 'person',
      back: '#8d99ae',
      front: '#8d5b4c',
      extra: '#2b2d42',
    },
    rank: 14,
  },
]

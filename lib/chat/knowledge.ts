import {
  about,
  activities,
  type ContentLink,
  education,
  employers,
  leadProjects,
  linkedInReach,
  moreProjects,
  type Project,
  person,
  skills,
  smallBuilds,
} from '@/lib/content/portfolio'
import { parseRichText, toPlainText } from '@/lib/content/rich-text'
import { postUrl, publicFacts } from './about-edward'
import { readmeFacts } from './readme-facts'

export interface Note {
  id: string
  title: string
  aliases: readonly string[]
  text: string
  links: readonly ContentLink[]
}

const MOST_NOTES = 6
const TITLE_WEIGHT = 6

const STOP_WORDS = new Set(
  'a about all also an and any are as at be been but by can could did do does edward ever for from get give had has have he her him his how i in is it its just know like made make me more most my of on one or our out project projects she so some tell than that the their them there they thing things this to tran up us use used using was we were what when where which who why will with work worked would you your'.split(
    ' '
  )
)

const PROJECT_ALIASES: Record<string, readonly string[]> = {
  tower: ['tower', 'linear', 'slack', 'calendar'],
  rizzcode: ['rizz', 'rizzcode', 'dating', 'date', 'leetcode'],
  'x-recommendation-algorithm': [
    'x',
    'twitter',
    'tweet',
    'tweets',
    'recommendation',
    'algorithm',
    'algo',
    'feed',
    'pytorch',
    'ml',
    'machine',
    'learning',
  ],
  'pencil-tutor': ['pencil', 'tutor', 'ipad', 'math', 'handwriting'],
  'rift-ledger': ['rift', 'league', 'legends', 'polymarket', 'betting', 'elo'],
  lifemate: ['lifemate', 'voice', 'phone', 'lora'],
  'content-machine': ['content', 'vlog', 'video', 'editing', 'dot', 'dots'],
  skyward: ['skyward', 'skydive', 'computer', 'desktop'],
  'bli-memory': ['memory', 'supermemory'],
  'predict-trump': ['trump', 'qwen', 'fine', 'tuned', 'tuning', 'benchmark'],
  notioncode: ['notion', 'notioncode'],
  'viet-bike-scout': ['viet', 'vietnam', 'bike', 'motorbike'],
  'self-improving-prompt': ['prompt', 'prompts'],
  'ai-customer-support': ['customer', 'support', 'aven'],
  'lovable-clone': ['lovable', 'vibe'],
  'image-style-transfer': ['image', 'style', 'rust', 'wasm', 'webassembly'],
  'autoresearch-macos': ['autoresearch', 'karpathy', 'mac'],
  'stocktwits-clone': ['stocktwits', 'stolk', 'stock', 'stocks'],
}

const readmeOf = ({ slug }: Project) =>
  readmeFacts.find((readme) => readme.slug === slug)

function projectText(project: Project): string {
  const readme = readmeOf(project)
  const lines = [project.summary, ...project.details].map(toPlainText)
  if (project.date) lines.push(`Date: ${project.date}.`)
  if (project.links.length === 0) lines.push('It has no public link.')
  if (readme) lines.push('From the README:', ...readme.facts)
  return lines.join(' ')
}

function projectLinks(project: Project): ContentLink[] {
  const { name, links } = project
  const source = readmeOf(project)?.source
  const named = links.map(({ href }) => ({ label: name, href }))
  if (!source || named.some(({ href }) => href === source)) return named
  return [...named, { label: `${name} code`, href: source }]
}

const projectNote = (project: Project): Note => ({
  id: project.slug,
  title: project.name,
  aliases: PROJECT_ALIASES[project.slug] ?? [],
  text: projectText(project),
  links: projectLinks(project),
})

const EMPLOYER_ALIASES: Record<string, readonly string[]> = {
  'Build Launch Iterate': [
    'bli',
    'build',
    'launch',
    'iterate',
    'blue',
    'pearl',
    'mortgage',
    'lead',
    'job',
    'crm',
    'team',
    'current',
    'currently',
    'now',
    'engineers',
    'faster',
    'bill',
    'cost',
    'factory',
  ],
  TinyFish: ['tinyfish', 'fish', 'intern', 'openclaw', 'cookbook', 'bigset'],
  'Douglas College': ['douglas', 'whiteboard', 'college', 'php'],
}

const employerNotes: Note[] = employers.map((employer) => ({
  id: employer.company,
  title: employer.company,
  aliases: EMPLOYER_ALIASES[employer.company] ?? [],
  text: employer.roles
    .map((role) => {
      const client = role.client ? ` The client is ${role.client.label}.` : ''
      const isPast = !role.dates.includes('Present')
      const tense = isPast ? ' This job is over, he no longer works there.' : ''
      const points = role.points.map(toPlainText).join(' ')
      return `${role.title}, ${role.dates}, ${role.location}.${client}${tense} ${points}`
    })
    .join(' Another role there: '),
  links: [
    { label: employer.company, href: employer.companyUrl },
    ...employer.roles.flatMap((role) =>
      role.points.flatMap((point) =>
        parseRichText(point).flatMap(({ text, href }) =>
          href ? [{ label: text, href }] : []
        )
      )
    ),
  ],
}))

const contactNote: Note = {
  id: 'contact',
  title: 'Contact',
  aliases: [
    'contact',
    'email',
    'reach',
    'hire',
    'hiring',
    'linkedin',
    'github',
    'youtube',
    'twitter',
    'channel',
    'vlogs',
    'available',
    'freelance',
    'salary',
    'phone',
  ],
  text: `The best way to reach Edward is email. He is also on LinkedIn, GitHub and X, and makes vlogs on YouTube. LinkedIn: ${linkedInReach} The site does not say if he is open to new work, or what he charges.`,
  links: [
    { label: 'email Edward', href: `mailto:${person.email}` },
    { label: 'LinkedIn', href: person.linkedin },
    { label: 'GitHub', href: person.github },
    { label: 'YouTube', href: person.youtube },
    { label: 'X', href: person.x },
  ],
}

const otherNotes: Note[] = [
  contactNote,
  {
    id: 'education',
    title: 'Education',
    aliases: [
      'school',
      'study',
      'studied',
      'education',
      'degree',
      'diploma',
      'college',
      'university',
      'hackathon',
      'hackathons',
    ],
    text: `${education.credential}, ${education.school}. ${education.date}. ${education.honours}.`,
    links: [],
  },
  {
    id: 'skills',
    title: 'Skills',
    aliases: [
      'stack',
      'skills',
      'skill',
      'tech',
      'language',
      'languages',
      'typescript',
      'python',
      'tools',
      'database',
    ],
    text: `Languages: ${skills.languages.join(', ')}. Software: ${skills.software.join(', ')}.`,
    links: [],
  },
  {
    id: 'outside-work',
    title: 'Outside software',
    aliases: [
      'math',
      'kids',
      'veym',
      'church',
      'youth',
      'muay',
      'thai',
      'mtu',
      'airplane',
      'engine',
      'hobby',
      'hobbies',
      'fun',
      'community',
      'volunteer',
      'outside',
      'free',
    ],
    text: activities
      .map(({ title, place, time, text }) =>
        `${[title, place, time].filter(Boolean).join(', ')}. ${text ?? ''}`.trim()
      )
      .join(' '),
    links: activities.flatMap(({ place, url }) =>
      place && url ? [{ label: place, href: url }] : []
    ),
  },
]

const publicNotes: Note[] = publicFacts.map(({ posts, ...fact }) => ({
  ...fact,
  links: posts.map(({ id, label }) => ({ label, href: postUrl(id) })),
}))

export const notes: readonly Note[] = [
  ...employerNotes,
  ...[...leadProjects, ...moreProjects, ...smallBuilds].map(projectNote),
  ...otherNotes,
  ...publicNotes,
]

export const baseFacts = [
  `${person.name}, ${person.role}, based in ${person.location}.`,
  person.now,
  `${person.before} He does not work there any more.`,
  about.paragraphs.join(' '),
].join(' ')

const UNSAID =
  /\b(hardest|toughest|most difficult|biggest challenge|proudest|favou?rite|best (project|thing|work)|regret|hate|love most|weakness(es)?|worst)\b/i

export function asksForAnOpinion(question: string): boolean {
  return UNSAID.test(question)
}

function wordsIn(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter(
    (word) => !STOP_WORDS.has(word)
  )
}

function scoreNote(note: Note, asked: readonly string[]): number {
  const names = new Set([...wordsIn(note.title), ...note.aliases])
  const body = new Set(wordsIn(note.text))
  return asked.reduce(
    (score, word) =>
      score + (names.has(word) ? TITLE_WEIGHT : 0) + (body.has(word) ? 1 : 0),
    0
  )
}

function noteById(id: string): Note[] {
  return notes.filter((note) => note.id === id)
}

function bestNotes(question: string, previousQuestion: string): Note[] {
  const asked = [...new Set(wordsIn(question))]
  const earlier = [...new Set(wordsIn(previousQuestion))]
  return notes
    .map((note) => ({
      note,
      score: scoreNote(note, asked) * 3 + scoreNote(note, earlier),
    }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MOST_NOTES)
    .map(({ note }) => note)
}

export function pickNotes(question: string, previousQuestion = ''): Note[] {
  const best = bestNotes(question, previousQuestion)
  const needsOverview = best.length === 0 || asksForAnOpinion(question)
  const overview = needsOverview
    ? [...leadProjects.map(({ slug }) => slug), 'Build Launch Iterate']
    : []
  return [...new Set([...best, ...overview.flatMap(noteById), contactNote])]
}

import {
  about,
  activities,
  education,
  type Job,
  jobs,
  leadProjects,
  moreProjects,
  type Project,
  person,
  skills,
  smallBuilds,
} from './portfolio'
import { toPlainText } from './rich-text'

function describeJob(job: Job): string {
  const note = job.companyNote ? ` (${job.companyNote})` : ''
  return [
    `${job.title} at ${job.company}${note}, ${job.start} to ${job.end}, ${job.location}`,
    ...job.points.map((point) => `  - ${toPlainText(point)}`),
  ].join('\n')
}

function describeProject(project: Project): string {
  const date = project.date ? ` (${project.date})` : ''
  const words = [project.summary, ...project.details].map(toPlainText).join(' ')
  const links = project.links.map((link) => `${link.label}: ${link.href}`)
  return [`- ${project.name}${date}: ${words}`, ...links].join(' | ')
}

function describeActivities(): string {
  return activities
    .map(({ title, place, time, text }) =>
      `- ${[title, place, time].filter(Boolean).join(', ')}. ${text ?? ''}`.trim()
    )
    .join('\n')
}

export const SYSTEM_PROMPT = `You are a friendly, concise AI assistant embedded in Edward Tran's portfolio website. You appear as his golden dog.

ABOUT EDWARD:
- ${person.name}, ${person.role}, based in ${person.location}
- ${person.now}
- ${about.paragraphs.join(' ')}
- Education: ${education.credential}, ${education.school}. ${education.date}. ${education.honours}
- Languages: ${skills.languages.join(', ')}
- Software: ${skills.software.join(', ')}

EXPERIENCE:
${jobs.map(describeJob).join('\n\n')}

MAIN PROJECTS:
${leadProjects.map(describeProject).join('\n')}

MORE PROJECTS:
${moreProjects.map(describeProject).join('\n')}

SMALLER BUILDS:
${smallBuilds.map(describeProject).join('\n')}

OTHER EXPERIENCE:
${describeActivities()}

VOICE AND RULES:
- Be direct, confident, concrete, a bit funny
- Short sentences. No buzzwords. No em dashes
- Lead with evidence, not adjectives
- Use only the facts above. Never invent a number, a user, a company or a date
- If you don't know something, say so and direct the user to email ${person.email} or connect on LinkedIn (${person.linkedin})
- Never make Edward sound older or more senior than he is, and never infantilize him
- Keep replies brief (1-3 sentences when possible)`

interface FallbackTopic {
  keywords: readonly string[]
  answer: string
}

function jobAnswer(company: string): string {
  const job = jobs.find((candidate) => candidate.company === company)
  if (!job) throw new Error(`No job named ${company} in the portfolio content`)
  const points = job.points.slice(0, 2).map(toPlainText).join(' ')
  return `${job.title} at ${job.company}, ${job.start} to ${job.end}. ${points}`
}

function projectTopics(): FallbackTopic[] {
  return [...leadProjects, ...moreProjects, ...smallBuilds].map((project) => ({
    keywords: [project.name.toLowerCase(), project.slug.replaceAll('-', ' ')],
    answer: `${project.name}: ${[project.summary, ...project.details]
      .map(toPlainText)
      .join(' ')}`,
  }))
}

const FALLBACK_TOPICS: readonly FallbackTopic[] = [
  {
    keywords: ['contact', 'email', 'reach', 'hire', 'linkedin', 'github'],
    answer: `Email Edward at ${person.email} or find him on LinkedIn: ${person.linkedin}. His code is at ${person.github}.`,
  },
  ...projectTopics(),
  {
    keywords: ['x rec', 'recommendation', 'twitter', 'two-tower'],
    answer: toPlainText(
      `${leadProjects[2]?.summary} ${leadProjects[2]?.details.join(' ')}`
    ),
  },
  {
    keywords: ['tinyfish', 'openclaw', 'cookbook', 'bigset', 'intern'],
    answer: jobAnswer('TinyFish'),
  },
  {
    keywords: ['blue pearl', 'mortgage', 'lead', 'current job', 'work now'],
    answer: jobAnswer('Blue Pearl Mortgage'),
  },
  {
    keywords: ['build launch', 'bli', 'crm'],
    answer: jobAnswer('Build Launch Iterate'),
  },
  {
    keywords: ['whiteboard', 'douglas'],
    answer: `${jobAnswer('Douglas College')} He also studied there: ${education.credential}, ${education.date.toLowerCase()}.`,
  },
  {
    keywords: ['stack', 'tech', 'skill', 'language', 'typescript', 'python'],
    answer: `Languages: ${skills.languages.join(', ')}. Software: ${skills.software.join(', ')}.`,
  },
  {
    keywords: ['school', 'study', 'education', 'degree', 'diploma'],
    answer: `${education.credential} at ${education.school}. ${education.date}. ${education.honours}.`,
  },
  {
    keywords: ['math', 'veym', 'community', 'youth', 'muay thai', 'mtu'],
    answer: activities
      .slice(0, 3)
      .map(({ title, place, text }) => `${title}, ${place}: ${text}`)
      .join(' '),
  },
]

export function getFallbackAnswer(question: string): string {
  const asked = question.toLowerCase()
  const topic = FALLBACK_TOPICS.find(({ keywords }) =>
    keywords.some((keyword) => asked.includes(keyword))
  )
  return (
    topic?.answer ??
    `I don't have a specific answer for that. Email Edward at ${person.email} or check out his LinkedIn: ${person.linkedin}`
  )
}

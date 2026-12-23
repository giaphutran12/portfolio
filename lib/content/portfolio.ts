export interface ContentLink {
  label: string
  href: string
}

export interface Demo {
  video: string
  poster: string
}

export interface Project {
  slug: string
  name: string
  summary: string
  date?: string
  details: readonly string[]
  links: readonly ContentLink[]
  demo?: Demo
  film?: Demo
  currentPicture?: string
  pictureAlt?: string
  demoNote?: string
}

export interface Role {
  title: string
  dates: string
  location: string
  client?: ContentLink
  points: readonly string[]
}

export interface Employer {
  company: string
  companyUrl: string
  companyNote?: string
  roles: readonly Role[]
}

export interface Activity {
  title: string
  place?: string
  url?: string
  time?: string
  text?: string
}

function demoFor(slug: string): Demo {
  return { video: `/demos/${slug}.mp4`, poster: `/demos/${slug}.avif` }
}

function filmFor(slug: string): Demo {
  return { video: `/films/${slug}.mp4`, poster: `/films/${slug}.avif` }
}

function pictureFor(slug: string): string {
  return `/project-pic/posters/${slug}.avif`
}

export const person = {
  name: 'Edward Tran',
  role: 'AI Engineer',
  location: 'Vancouver',
  now: 'Lead software engineer at Build Launch Iterate (BLI).',
  before: 'Previously an intern at TinyFish.',
  email: 'giaphutran012@gmail.com',
  github: 'https://github.com/giaphutran12',
  linkedin: 'https://www.linkedin.com/in/edwardtran123/',
  youtube: 'https://www.youtube.com/@edwardtran137',
  x: 'https://x.com/yappyeddy123',
  website: 'https://www.edwardtran.ca',
} as const

export const contactLinks = [
  { label: 'Email', href: `mailto:${person.email}` },
  { label: 'LinkedIn', href: person.linkedin },
  { label: 'GitHub', href: person.github },
  { label: 'YouTube', href: person.youtube },
  { label: 'X', href: person.x },
] as const

export const about = {
  heading: 'I build things that work.',
  paragraphs: [
    'AI engineer who ships. Not “I watched a tutorial” ships. I lead 8 engineers at Build Launch Iterate.',
    'After work I teach kids math, lead youth at VEYM, train Muay Thai, and make vlogs.',
  ],
} as const

export const leadProjects: readonly Project[] = [
  {
    slug: 'tower',
    name: 'Tower',
    summary:
      'One app with a built-in AI assistant. It replaced our Linear, Slack, email and calendar subscriptions.',
    details: ['I built it at BLI. It’s BLI’s proprietary software.'],
    links: [],
    film: filmFor('tower'),
    pictureAlt: 'Tower, the all-in-one work app, on screen',
  },
  {
    slug: 'rizzcode',
    name: 'RizzCode',
    summary: 'LeetCode, but for dating.',
    date: 'Jul to Sep 2026',
    details: [
      'Grind rizz like LeetCode: **67 problems** from Easy to Hard, an AI date that texts back, and an AI judge that grades you.',
    ],
    links: [{ label: 'Open RizzCode', href: 'https://rizzcodes.com' }],
    demo: demoFor('rizzcode'),
    currentPicture: pictureFor('rizzcode'),
    pictureAlt:
      'RizzCode home page with the headline: Stop rehearsing. Start getting good reps.',
  },
  {
    slug: 'x-recommendation-algorithm',
    name: 'X’s recommendation algorithm',
    summary:
      'I reimplemented X’s rec algorithm: a 5-stage pipeline that narrows **50K tweets** to a personalized 50.',
    date: 'Mar 2026',
    details: [
      'Trained a two-tower neural network in PyTorch on **670K+ samples**, then exported it to ONNX so it runs in TypeScript.',
    ],
    links: [
      {
        label: 'Open the web app',
        href: 'https://x-recommendation-algo.vercel.app/',
      },
      {
        label: 'Code',
        href: 'https://github.com/giaphutran12/x-recommendation-algo',
      },
      {
        label: 'X’s original',
        href: 'https://github.com/xai-org/x-algorithm',
      },
    ],
    demo: demoFor('x-recommendation-algorithm'),
    film: filmFor('x-recommendation-algorithm'),
    currentPicture: pictureFor('x-recommendation-algorithm'),
    pictureAlt:
      'A ranked feed where each post shows why it was picked, next to sliders for the algorithm weights',
  },
]

export function leadProject(slug: string): Project {
  const project = leadProjects.find((candidate) => candidate.slug === slug)
  if (!project) throw new Error(`No lead project named ${slug}`)
  return project
}

export const moreProjects: readonly Project[] = [
  {
    slug: 'pencil-tutor',
    name: 'Pencil Tutor',
    summary: 'Tutoring at 0.1x the cost.',
    date: 'Nov 2026 to now',
    details: [
      'A math tutoring iPad app that reads your handwriting, gives hints, teaches concepts and test-preps you.',
    ],
    links: [
      {
        label: 'Code',
        href: 'https://github.com/pencil-tutor-app/pencil-tutor',
      },
    ],
    demo: demoFor('pencil-tutor'),
    currentPicture: pictureFor('pencil-tutor'),
    pictureAlt:
      'Handwritten calculus on an iPad with the wrong step circled in red and a hint beside it',
  },
  {
    slug: 'content-machine',
    name: 'Content Machine',
    summary: 'Your AI agent edits your vlogs.',
    date: 'Dec 2026',
    details: [
      'Raw clips and a voice memo go in, a finished cut comes out: the AI only writes the plan, and the framework around it does the real work.',
    ],
    links: [
      {
        label: 'Code',
        href: 'https://github.com/giaphutran12/content-machine',
      },
    ],
    film: filmFor('content-machine'),
    currentPicture: pictureFor('content-machine'),
    pictureAlt:
      'Three frames from a vlog that Content Machine cut in Pleiku, Vietnam',
  },
  {
    slug: 'rift-ledger',
    name: 'Rift Ledger',
    summary: 'A League of Legends betting analyst for Polymarket.',
    date: 'Oct to Nov 2026',
    details: [
      'Reads live Polymarket odds every 30 min. My Elo model beat the market’s pre-match odds on 21 pro matches.',
    ],
    links: [{ label: 'Demo', href: 'https://rift-ledger-two.vercel.app/demo' }],
    demo: demoFor('rift-ledger'),
    currentPicture: pictureFor('rift-ledger'),
    pictureAlt:
      'Rift Ledger comparing market odds with model odds for two matches',
  },
  {
    slug: 'lifemate',
    name: 'LifeMate',
    summary: 'A voice agent that uses phone apps.',
    date: 'Oct to Nov 2026',
    details: [
      'Fine-tuned Qwen3.5 4B (LoRA) to run phone apps by voice. It got **2x** better at finishing tasks in 2 weeks.',
    ],
    links: [],
  },
  {
    slug: 'skyward',
    name: 'Skyward',
    summary: 'I took apart OpenAI’s Skydive and built my own.',
    date: 'Dec 2026',
    details: [
      'It can open a new note and type in it, and that is about it: computer use is still really limited.',
    ],
    links: [],
    currentPicture: pictureFor('skyward'),
    pictureAlt:
      'The Skyward Mac app in its offline test mode, asking for approval before a click',
  },
  {
    slug: 'bli-memory',
    name: 'BLI Memory',
    summary: 'In-house long-term memory for AI coding agents.',
    date: 'Sep 2026',
    details: [
      'Replaced our $399/mo Supermemory plan with memory we built on Postgres.',
    ],
    links: [],
  },
  {
    slug: 'predict-trump',
    name: 'Predict Trump',
    summary: 'A fine-tuned model that guesses what Trump says next.',
    date: 'Aug 2026',
    details: [
      'Fine-tuned Qwen3 8B and Qwen3.5 9B (3 runs, largest 28,010 examples).',
      'Caught my own benchmark leaking future data (157 of 560 test contracts), rebuilt it, and published the negative result.',
      'Learned a knowledge graph beats fine-tuning here: it doubled name recall (8.8% to 18.0%).',
    ],
    links: [
      {
        label: 'Code',
        href: 'https://github.com/giaphutran12/predict-trump',
      },
    ],
    demo: demoFor('predict-trump'),
    currentPicture: pictureFor('predict-trump'),
    pictureAlt: 'The Predict Trump repository on GitHub',
  },
]

export const smallBuilds: readonly Project[] = [
  {
    slug: 'notioncode',
    name: 'NotionCode',
    summary: 'Let your whole team ship code without ever leaving Notion.',
    details: [],
    links: [{ label: 'Open', href: 'https://notion-code-landing.vercel.app' }],
    demo: demoFor('notioncode'),
    currentPicture: pictureFor('notioncode'),
    pictureAlt: 'NotionCode home page: Drag a ticket. Ship a migration.',
  },
  {
    slug: 'viet-bike-scout',
    name: 'Viet Bike Scout',
    summary:
      'Browser agents visit motorbike rental shops in Vietnam and compare the prices for you.',
    details: [],
    links: [{ label: 'Open', href: 'https://viet-bike-scout.vercel.app' }],
    demo: demoFor('viet-bike-scout'),
    film: filmFor('viet-bike-scout'),
    currentPicture: pictureFor('viet-bike-scout'),
    pictureAlt: 'Browser agents reading several motorbike rental sites at once',
  },
  {
    slug: 'self-improving-prompt',
    name: 'Self-Improving Prompt',
    summary:
      'Tests your prompt, works out why it failed, writes a better one, repeats.',
    details: [],
    links: [
      {
        label: 'Code',
        href: 'https://github.com/giaphutran12/self-improving-prompt',
      },
    ],
    demo: demoFor('self-improving-prompt'),
    film: filmFor('self-improving-prompt'),
    currentPicture: pictureFor('self-improving-prompt'),
    pictureAlt: 'Diagram of the prompt improvement loop',
  },
  {
    slug: 'ai-customer-support',
    name: 'AI Customer Support',
    summary: 'A support agent you can call. It answers from the company docs.',
    details: [],
    links: [
      {
        label: 'Code',
        href: 'https://github.com/giaphutran12/ai-customer-support-agent-aven',
      },
    ],
    demo: demoFor('ai-customer-support'),
    film: filmFor('ai-customer-support'),
    currentPicture: pictureFor('ai-customer-support'),
    pictureAlt: 'A live voice call with the support agent, transcribed',
  },
  {
    slug: 'lovable-clone',
    name: 'Lovable Clone',
    summary: 'Type a prompt, get a working website next to the chat.',
    details: [],
    links: [{ label: 'Open', href: 'https://vibe-saas-psi.vercel.app' }],
    demo: demoFor('lovable-clone'),
    film: filmFor('lovable-clone'),
    currentPicture: pictureFor('lovable-clone'),
    pictureAlt:
      'A chat on the left and the dashboard it generated on the right',
  },
  {
    slug: 'image-style-transfer',
    name: 'Image Style Transfer',
    summary:
      'Turns photos into paintings in your browser, with Rust and WebAssembly.',
    details: [],
    links: [
      { label: 'Open', href: 'https://webassembly-image-transfer.vercel.app' },
    ],
    demo: demoFor('image-style-transfer'),
    film: filmFor('image-style-transfer'),
    currentPicture: pictureFor('image-style-transfer'),
    pictureAlt: 'A photo of Edward by the sea and the same photo as a painting',
  },
  {
    slug: 'autoresearch-macos',
    name: 'AutoResearch on a Mac',
    summary:
      'Karpathy’s autoresearch on my Mac: AI agents train a tiny language model.',
    details: [],
    links: [
      {
        label: 'Code',
        href: 'https://github.com/giaphutran12/autoresearch-macos',
      },
    ],
    demo: demoFor('autoresearch-macos'),
    film: filmFor('autoresearch-macos'),
    currentPicture: pictureFor('autoresearch-macos'),
    pictureAlt: 'The tiny language model writing nonsense in a terminal',
  },
  {
    slug: 'stocktwits-clone',
    name: 'StockTwits Clone',
    summary: 'Twitter for stocks. AI rates how good each take is.',
    details: [],
    links: [{ label: 'Open', href: 'https://stocktwits-clone-2.vercel.app' }],
    demo: demoFor('stocktwits-clone'),
    film: filmFor('stocktwits-clone'),
    currentPicture: pictureFor('stocktwits-clone'),
    pictureAlt: 'A feed of stock posts, each with an AI rating',
  },
]

export const employers: readonly Employer[] = [
  {
    company: 'Build Launch Iterate',
    companyUrl: 'https://buildlaunchiterate.ca',
    companyNote: 'BLI',
    roles: [
      {
        title: 'Lead Software Engineer',
        dates: 'Apr 2026 to Present',
        location: 'Remote, Surrey, BC, Canada',
        client: { label: 'Blue Pearl Mortgage', href: 'https://bluepearl.ca' },
        points: [
          'Core team across 6 client products: I run client meetings, set product direction and the engineering rules.',
          'Lead 8 engineers. Onboarded 4+ interns who shipped production code in their first week.',
          'Built Tower, one app with a built-in AI assistant that replaced our Linear, Slack, email and calendar subscriptions.',
          'Cut the company’s AI bill **79%** ($50 to $10.67 a day) with the same output, through model routing and caching.',
          'Made a production query **300x** faster (22 s to 73 ms) and our desktop app 4x faster with 45% less memory.',
          'Built a **software factory** that turns production errors into fixes, shipped as tested pull requests.',
        ],
      },
      {
        title: 'Software Engineer',
        dates: 'Aug 2025 to Jan 2026',
        location: 'Surrey, BC, Canada',
        points: [
          'Launched an all-in-one CRM that managed $2M+ daily, and secured a **6-figure** enterprise contract.',
          'Built a Loan Proposal and AML tool to save brokers 2h/day. Rebuilt the company website to be 2x faster and convert 3x better.',
        ],
      },
    ],
  },
  {
    company: 'TinyFish',
    companyUrl: 'https://www.tinyfish.ai/',
    companyNote: '47M Series A',
    roles: [
      {
        title: 'Software Engineering Intern',
        dates: '2026',
        location: 'Remote, San Francisco, USA',
        points: [
          'Wrote the first TinyFish plugin for [OpenClaw](https://github.com/openclaw/openclaw/pull/58645) (**395k** stars). The PR built on it merged to main.',
          'Was a core maintainer of [tinyfish-cookbook](https://github.com/tinyfish-io/tinyfish-cookbook), chosen by TinyFish. Helped grow it from 1.1k to **2.3k** stars with 4 apps and 2 skills.',
          'Represented TinyFish as the booth engineer at Agentic AI Build Week, a **2,000**-builder hackathon in Vietnam.',
          'Fixed launch issues in [BigSet](https://github.com/tinyfish-io/bigset-oss) (TinyFish’s open-source dataset builder, **1.7k** stars): setup, live status, emails.',
        ],
      },
    ],
  },
  {
    company: 'Douglas College',
    companyUrl: 'https://www.douglascollege.ca/',
    roles: [
      {
        title: 'Software Engineer Intern',
        dates: 'Apr 2024 to Dec 2024',
        location: 'New Westminster, BC, Canada',
        points: [
          'Built WhiteBoard v4 (internal tool, IT department): 120+ DAU, cut time spent delegating organizational tasks by 75%.',
          'IP-based log in, CRUD using PHP and MySQL, sub 50ms latency.',
        ],
      },
    ],
  },
]

export const education = {
  school: 'Douglas College',
  credential: 'Diploma in Computer Science',
  date: 'Graduation: Jan 2026',
  honours:
    '4x honour roll, Dean’s List, 4x hackathon winner incl. Codex Build Weekend',
} as const

export const hackathonPhoto = {
  src: '/project-pic/codex-hackathon.avif',
  alt: 'Edward and three teammates smiling behind a 3rd place board at the OpenAI Codex Hackathon',
  caption: '3rd place, OpenAI Codex Hackathon, Ho Chi Minh City, Dec 2026',
} as const

export const linkedInReach =
  '537K views on my posts in the past year, 173K on one.'

export const lifePhotos = [
  {
    src: '/project-pic/pleiku-kids.avif',
    alt: 'Edward giving a thumbs up in front of a crowd of kids',
    caption: 'With the kids in Pleiku, Vietnam',
  },
  {
    src: '/project-pic/muay-thai.avif',
    alt: 'Edward in red and blue Muay Thai shorts, in the gym mirror',
    caption: 'Muay Thai, after training',
  },
] as const

export const skills = {
  languages: ['TypeScript/JavaScript', 'SQL', 'Python', 'C++', 'Java', 'PHP'],
  software: [
    'Claude Code',
    'Codex',
    'Next.js',
    'Postgres',
    'Supabase',
    'AI SDK',
    'Mastra',
    'MCP',
    'Railway',
  ],
} as const

export const activities: readonly Activity[] = [
  {
    title: 'Founder',
    place: 'Smart Math BC',
    url: 'https://www.linkedin.com/company/smart-math-bc',
    text: 'I pitch and sell to moms. I teach kids to do math.',
  },
  {
    title: 'Gas Turbine Technician Intern',
    place: 'MTU Aero Engines',
    url: 'https://www.mtu.de',
    text: 'I help taking apart a HUGE airplane engine and putting it back together.',
  },
  {
    title: 'Youth Leader',
    place: 'VEYM',
    url: 'https://veym.net',
    time: '7 years',
    text: 'I teach kids about Jesus and the Catholic faith. My public speaking is natural at this point.',
  },
  {
    title: 'Campus Ambassador',
    place: 'vancouver.dev',
    url: 'https://vancouver.dev',
    time: '3 years',
    text: 'I helped host 10+ tech events.',
  },
  {
    title: 'Muay Thai',
    time: '6 months',
  },
]

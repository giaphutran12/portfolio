/**
 * What the public READMEs say, in short plain facts. Kept by hand so a README
 * edit cannot change what the dragon says. Marketing claims are left out.
 */
export interface ReadmeFacts {
  slug: string
  source: string
  facts: readonly string[]
}

export const readmeFacts: readonly ReadmeFacts[] = [
  {
    slug: 'x-recommendation-algorithm',
    source: 'https://github.com/giaphutran12/x-recommendation-algo',
    facts: [
      'The five stages are retrieval, hydration, filtering, scoring and selection. Retrieval runs its sources in parallel, the other stages run in order.',
      'There are 10 filters, for example duplicates, blocked authors, muted keywords and tweets older than 7 days. There are 4 scorers.',
      'The two-tower network has one tower for the user and one for the tweet, and combines them with a dot product. It predicts like, reply, repost, click, follow and not interested.',
      'The README explains why two towers: user vectors can be computed once, then any tweet can be scored against them quickly.',
      'Stack: Next.js, Supabase with pgvector, PyTorch for training, ONNX Runtime for inference in TypeScript.',
      'It is a demo for a single persona, not a live X product.',
    ],
  },
  {
    slug: 'rizzcode',
    source: 'https://rizzcodes.com',
    facts: [
      'Practice covers in person talks and messaging. A rep is three to six turns with an AI persona, then an AI judge scores it on five criteria.',
      'The verdicts are FUMBLED, COOKED or ATE.',
      'Guests can finish three exercises before it asks for an account.',
      'It has XP, levels, streaks and a contribution graph.',
      'Stack: Next.js, Vercel AI SDK, Zod and Supabase.',
    ],
  },
  {
    slug: 'pencil-tutor',
    source: 'https://github.com/pencil-tutor-app/pencil-tutor',
    facts: [
      'A native iPad app in SwiftUI and PencilKit. The student writes with an Apple Pencil, and when a finished line has a clear mistake the tutor circles it in red, writes a short hint and says it out loud.',
      'The student can talk to the tutor by voice, type in their own problem, or ask it to teach a new concept.',
      'A "Not a mistake" button lets the student disagree with a hint.',
    ],
  },
  {
    slug: 'content-machine',
    source: 'https://github.com/giaphutran12/content-machine',
    facts: [
      'It takes raw phone clips and one voice memo, and renders vertical cuts plus a Premiere timeline.',
      'The steps are inventory, transcribe, plan, check and render. Planning is the only AI step. The check is plain code that stops a bad draft.',
    ],
  },
  {
    slug: 'predict-trump',
    source: 'https://github.com/giaphutran12/predict-trump',
    facts: [
      'It is a paper trading research project. It has no wallet and places no orders.',
      'The README says neither benchmark proves it can predict an unprompted future action or beat a market.',
      'A compact relationship memory, built as a graph of people, places and events, is the part that helped name recall.',
    ],
  },
  {
    slug: 'notioncode',
    source: 'https://github.com/giaphutran12/notioncode-cli',
    facts: [
      'It turns a Notion ticket into an AI coding run, then writes the status and the pull request link back to the same card.',
      'It runs one ticket at a time, and falls back across OpenAI, Anthropic and Gemini.',
    ],
  },
  {
    slug: 'viet-bike-scout',
    source: 'https://github.com/giaphutran12/viet-bike-scout',
    facts: [
      'It searches Ho Chi Minh City, Hanoi, Da Nang and Nha Trang, and you can watch the browser agents work live.',
      'The README explains why it exists: rental shops in Vietnam do not list prices on any aggregator, so you would have to visit many websites.',
      'Stack: Next.js, TinyFish browser agents and Supabase for caching.',
    ],
  },
  {
    slug: 'self-improving-prompt',
    source: 'https://github.com/giaphutran12/self-improving-prompt',
    facts: [
      'You give it a prompt and test cases. One agent analyses why the prompt failed, another writes a better version, and it repeats.',
      'The README calls it a learning project.',
      'Stack: Next.js, FastAPI, PostgreSQL, Redis and Google Gemini.',
    ],
  },
  {
    slug: 'ai-customer-support',
    source: 'https://github.com/giaphutran12/ai-customer-support-agent-aven',
    facts: [
      'It scrapes a company website, stores the text as vectors and finds the relevant part before it answers, by text or voice.',
      'Stack: Next.js, Pinecone, Google Gemini, Vapi for voice and Firecrawl for scraping.',
    ],
  },
  {
    slug: 'lovable-clone',
    source: 'https://github.com/giaphutran12/vibe-saas',
    facts: [
      'The repo is called Vibe. Generated apps run in an isolated sandbox with a live preview.',
      'Stack: Next.js, tRPC, Prisma, Inngest, Clerk and E2B sandboxes.',
    ],
  },
  {
    slug: 'image-style-transfer',
    source:
      'https://github.com/giaphutran12/webassemby-rust-image-style-transfer',
    facts: [
      'The styles are fast neural style models in ONNX: Udnie, Candy, Mosaic, Rain Princess and Pointilism.',
      'Stack: Next.js, Rust compiled to WebAssembly, and ONNX.',
    ],
  },
  {
    slug: 'autoresearch-macos',
    source: 'https://github.com/giaphutran12/autoresearch-macos',
    facts: [
      'It is a fork. The idea and the original code are by Andrej Karpathy, not Edward.',
      'An AI agent edits the training code, trains for 5 minutes, keeps the change if the result improved, and repeats.',
    ],
  },
  {
    slug: 'stocktwits-clone',
    source: 'https://github.com/giaphutran12/stocktwits-clone-2',
    facts: [
      'The app is called Stolk, from stocks and stalking. Traders tag a ticker and mark a post bullish, bearish or neutral.',
      'Stack: Next.js, Prisma, Neon, Clerk, Inngest and Claude for the post ratings.',
    ],
  },
]

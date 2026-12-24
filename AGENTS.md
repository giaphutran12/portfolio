# edwardtran.ca

Edward's portfolio: Next.js, React, TypeScript, Bun, Biome, CSS modules, and a koi and dragon painted on a canvas.
This page only points. Open the one row that fits the job.

| You are touching | Read |
|---|---|
| The words, projects, films, the chat, the climb, the footer | `docs/portfolio.md` |
| The koi or the dragon (`components/effects/koi`) | `docs/dragon-glossary.md`, then `docs/dragon-map.md` for the one folder |
| A component, style, hook or type | `docs/conventions.md`, `PATTERNS.md` |
| Which component already exists | `COMPONENTS.md`, `components/README.md` |
| Colours, spacing, type, generated styles | `lib/styles/README.md` |
| WebGL | `lib/webgl/README.md` |
| Sanity, Shopify, HubSpot, Mailchimp | `lib/integrations/<name>/README.md` |
| What is ours and what is the starter's | `BOUNDARIES.md`, `ARCHITECTURE.md` |
| Where an idea or library came from | `docs/credits.md` |

## Always

- No comments in code, and functions of 36 lines or fewer: `lib/house-style.test.ts`.
- The code wins over any document. Fix the document in the same change.
- Look at every visible change on a phone (360 px) and a computer before merging.
- Run the test file next to what you touched. CI runs `bun run check`.
- Never move the dragon by feel: `components/effects/koi/behaviour-lock` records how he flies.

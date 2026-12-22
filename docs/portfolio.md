# The portfolio page

## Change the words

Everything the page says about Edward lives in `lib/content/portfolio.ts`: jobs,
projects, links, dates, skills, other experience. The page and the chat dog both
read that file, so one edit updates both. Sanity is not read by the page.

`**bold**` and `[label](url)` work inside summaries, details and job points.

## Add a demo clip

Drop the files in `public/demos/` and rebuild. No code change.

| File | What |
|------|------|
| `<slug>.mp4` | silent loop, 1600x1000, 8 to 15 s, under 4 MB |
| `<slug>.avif` | poster, 1600x1000 |

- The build looks for each file (`lib/content/demos.ts`). A missing clip is
  skipped and the project keeps its `currentPicture`. With neither, no box shows.
- Tower has no current picture. Until its clip arrives it shows a line drawing.
- `components/ui/demo-clip` shows the poster first, fetches the clip when it is
  within 400px of the screen, plays it at 40% visible, pauses it out of view.
  Reduced motion or data saver: the poster only, no download.

## The pieces

| Piece | Where | Note |
|-------|-------|------|
| Gold lines | `components/effects/gold-lines` | Drawn in a worker behind everything. Full strength at the top and at Contact, 20% behind text, one still frame for reduced motion. |
| Name | `components/effects/scramble-name` | Katakana sit on top of the real letters, so nothing moves. Font is a 4 KB subset of Shippori Mincho (OFL). |
| Dog and chat | `components/ui/ai-assistant` | Sits in the right gutter from 1180px, in the header bar below that. The chat code loads on hover, focus or click. |
| Chat facts | `lib/content/chat-facts.ts` | Built from the content file. |
| Page shell | `components/layout/portfolio-shell` | Ships without Lenis, GSAP and three.js. `<Wrapper>` still has them for other pages. |

All text is server-rendered. The page needs neither JavaScript nor WebGL to be read.

## Fonts

All fonts are files in `public/fonts`, each with its licence, loaded by
`lib/styles/fonts.ts` through `next/font/local`. The build never contacts Google.

| Font | Weights in the file | Characters |
|------|---------------------|------------|
| Cormorant Garamond | 300 to 400, variable | Latin, Vietnamese |
| Syne | 400 to 600, variable | Latin. Syne has no letters such as `ạ`, `ế` or `ư`, so those use the system font. |

To use a weight outside these ranges, rebuild the file from the Google Fonts
source with `fonttools varLib.instancer` and `pyftsubset`.

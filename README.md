# Edward Tran's portfolio

The site at https://www.edwardtran.ca: one page that climbs, a koi that turns into a
dragon, and a chat with the dragon.

```bash
bun install
cp .env.example .env.local   # only the chat needs a key
bun dev
```

- [docs/portfolio.md](docs/portfolio.md): change the words, add a clip, and how each part works
- [CLAUDE.md](CLAUDE.md): rules for code in this repo
- [CHANGELOG.md](CHANGELOG.md)

```
app/          the page, the chat route, metadata, icons
components/
  sections/   hero, about, projects, falls, experience, activities, contact
  layout/     header, opening, climb, footer, the shell round them
  effects/    the gold lines (field), the koi and the dragon (koi)
  ui/         link, picture, demo clip, chat
lib/
  content/    every word about Edward
  chat/       what the dragon knows and may say
  styles/     colours, fonts, global CSS
  scripts/    dev server, and the tools of the dragon
```

| Command | What |
|---------|------|
| `bun dev` | Dev server, and rebuilds the generated CSS |
| `bun run check` | Biome, types and tests, the same as CI |
| `bun run build` | Production build |
| `bun run setup:styles` | Writes `tailwind.css` and `root.css` from `lib/styles` |
| `bun run ask:dragon` | Asks the real model 15 questions |

Vercel deploys `main`. Every pull request gets a preview and a Lighthouse run
(needs the `VERCEL_TOKEN` secret).

Started from [Satūs](https://github.com/darkroomengineering/satus) by darkroom.engineering (MIT).

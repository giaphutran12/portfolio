# Portfolio of Edward Tran

Next.js 16, React 19 with the compiler, strict TypeScript, Tailwind v4 and CSS modules, Bun, Biome.
How every part of the page works: `docs/portfolio.md`. Keep it true when you change something.

## Rules

- Links go through `@/components/ui/link`, pictures through `@/components/ui/image`. Biome refuses raw `<a>` and `<img>`.
- CSS modules are imported as `s`. Class names are camelCase, files kebab-case.
- Import with `@/` from the root, never `../../`.
- All words about Edward live in `lib/content/portfolio.ts`. The page and the chat both read it.
- Colours, fonts and the 800px breakpoint live in `lib/styles/colors.ts` and `config.ts`. `tailwind.css` and `root.css` are generated: run `bun run setup:styles`, never edit them.
- Media queries: `--hover`, `--desktop`, `--reduced-motion`.
- The React compiler memoizes: no `useMemo`, `useCallback` or `memo`.
- Server components by default. `cacheComponents` is on, so anything read per request needs a `Suspense`.
- Input from outside is checked with Zod.
- Add no package and no helper before something uses it.

## Check

`bun run check` runs Biome, types and tests. CI runs the same on every pull request.
Commits run Biome and the types through lefthook.

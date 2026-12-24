# Map of the dragon code

`components/effects/koi`. Read [the words](dragon-glossary.md) first, then only the folder you work in.

A folder may import the folders above it in this table, never one below.
`folder-order.test.ts` checks that. Tests may import anything.

| Folder | Owns | Start at | Fast test |
|--------|------|----------|-----------|
| `shared/` | Numbers, vectors, seeded dice, the clock, small types everybody needs. | `numbers.ts` | the lock |
| `motion/` | How something with weight flies, smooth paths, following the window. Knows no animal. | `flight-motion.ts` | `world/world.test.ts` |
| `body/` | The shape of the animal: spine, head, legs, fins, hair, and how grown each part is. | `animal-body.ts` | `body/wind.test.ts`, `falling/fall-scene.test.ts` for legs |
| `page-parts/` | What is read from the page: words, border lines, covers, the koi of the loading screen. | `find-words.ts`, `word-pictures.ts` | none, look at the page |
| `drawing/` | Paints the animal: WebGL helpers, brush, shaders, packed shapes. The scripts that bake those shapes are in `lib/scripts/beast`. | `animal-painter.ts` | `animal-painter.test.ts` |
| `water/` | The river, the drawn water, and how words and films bend. | `pond.ts`, `river.ts` | `water/`, `behaviour-lock/water.test.ts` |
| `swimming/` | A koi in the water: its wishes, its muscles, the other koi. | `swimmer.ts` | the lock, `-t swim` |
| `eating/` | Food, the way to it, jaws, growing from it. | `food-planner.ts`, `meal.ts` | `eating/` |
| `flying/` | The dragon in the air: head, body behind it, roaming, diving, empty space. | `flight.ts` | `flying/` |
| `dancing/` | The dance at rest and round the last words. `flow.ts` is how he feels, `dance-moves.ts` what he can do, `phrase-cost.ts` what he likes about a way. | `dance.ts`, `dance-moves.ts` | `dancing/` |
| `falling/` | The climb, the change into the dragon, the coil, and the way back to it. | `fall-scene.ts` | `falling/` |
| `world/` | Who does what now. The whole story without a page. `pilot.ts` picks the way of the dragon; `diving.ts`, `inward-stroke.ts` and `staying-in-window.ts` are its ways beside food, dance and roaming. `koi-in-window.ts` holds the koi. | `world.ts`, `pilot.ts` | `world/` |
| `page/` | Joins the world to the page: start, stop, layout, frames, loading. | `open-pond.ts`, `pond-life.ts` | `page/` |

Run one with `bun test components/effects/koi/<folder>`. The whole suite needs
`bun run test`: it gives every file its own globals. The page tests install a fake
browser, and a dragon test that shares a process with it runs six times slower.

## The behaviour lock

`behaviour-lock/` plays eleven scripts through the real world, on a computer and on a
phone, and compares every second with a recording. It takes about 7 seconds.

```
bun test components/effects/koi/behaviour-lock
bun test components/effects/koi/behaviour-lock -t dance
```

- A failure says which script, which second and which part moved.
- A refactor never changes the recording. If motion changes on purpose, look at the
  film first, then run `bun components/effects/koi/behaviour-lock/record.ts`.
- Do not read `recorded-behaviour.txt`. It is 180 KB of numbers.
- Hair blown by wind is compared for ten seconds only. After that the last digit of a
  sine, which differs between machines, has grown into pixels.
- `water.test.ts` beside it plays the water on a fake graphics card and sums every number
  the card is told, picture by picture. When motion changes on purpose, run it with `-u`.
  For `drawing/`, `animal-painter.test.ts` compares
  them with `lib/scripts/beast-bench/painter-lock/recorded-numbers.txt` (`record.ts`
  beside it writes a new one). Neither sees the shaders: look at those.
- Nothing here sees `page/` and `page-parts/`: look at the page.
- `rear-bend.ts` measures how much the rear 45% of a body bends, and whether it is
  nearly straight.

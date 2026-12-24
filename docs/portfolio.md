# The portfolio page

## Change the words

Everything the page says about Edward lives in `lib/content/portfolio.ts`: jobs,
projects, links, dates, skills, other experience. The page and the chat both
read that file, so one edit updates both. Sanity is not read by the page.

`**bold**` and `[label](url)` work inside summaries, details and job points.

## Clips, films and pictures

The build picks the first one it finds for each project (`lib/content/demos.ts`):

1. `public/demos/<slug>.mp4` and `.avif`: a new silent demo clip, 1600x1000,
   8 to 15 s, under 4 MB. Drop the files in and rebuild. No code change.
2. `public/films/<slug>.mp4` and `.avif`: Edward's own film with sound, made
   small from `public/project-videos`. The page adds a sound button.
3. `currentPicture`: a still.

`components/ui/demo-clip` shows the poster first, asks for the video within 1200px
of the screen, plays it at 40% visible and pauses it out of view. Reduced motion
or data saver: the poster only.

To make a film small:

```bash
ffmpeg -i in.mp4 -vf "scale=960:600:force_original_aspect_ratio=increase,crop=960:600,fps=24" \
  -c:v libx264 -crf 31 -tune animation -pix_fmt yuv420p -c:a aac -ac 1 -b:a 56k \
  -movflags +faststart public/films/<slug>.mp4
```

## The page climbs

The hero stands at the bottom of the page and the reader climbs, on a computer and
on a phone. Wheel down, or a finger that goes up, is still "go on", but the view
travels up, so the koi swims the way we go. With reduced motion or without scripts
the page runs down as before.

| File | What |
|------|------|
| `lib/climb-start.ts` | A small script at the top of the shell, run before the first paint. It decides once, sets `data-climb="yes"` on `<html>`, and holds the window at the hero (or at the section in the address, or where the reader was before a reload) while the page arrives. |
| `lib/climb.ts` | Owns the direction. `isClimbing()`, `journey()` (pixels from the hero, whichever way the page goes), `goTo(section)`, `holdPlace(change)`. |
| `components/layout/climb` | The one place where input is turned over: Lenis for the wheel and the finger (`mover.ts`, `finger.ts`), and the keys (`keys.ts`). It also keeps the reader at the same words when the page grows, and handles links, the address and the way back. |

- Ask `journey()` for "how far along are we", never `window.scrollY`. Places on
  the page stay real page pixels.
- The order in the document never changes. Only CSS turns it, under
  `html[data-climb="yes"]`, at the end of each module: sections, and rows of
  projects and jobs. Inside a row everything reads from top to bottom.
- A headline is met first and waits under the bar while its rows come down from
  behind it (`.section-heading`, the names of the three big projects, the
  companies). It needs the ground of its section: `--ground`. The pond never
  draws what is behind such a headline (`lids.ts`).
- Scroll moments run the other way along the same track: `animation-direction:
  reverse` and the mirrored range. Change both when you tune one.
- The menu lands where a section begins for the reader (`beginOf`): in the middle
  if it fits the window, else at its lower edge.
- Next.js writes the history entry again while it starts. That is why the place
  for a reload is kept in the session storage, and why the section in the address
  is taken out and given back after the page has loaded.
- To see the page the usual way round on a computer, turn on reduced motion.

## The opening

`components/layout/opening`. In the first visit of a session the big koi swims a
ring of ink, counterclockwise: the ring is how much of the page is here. When all
of it is here the koi breaks away, straight up, and the ring opens past it. Then
it is in the pond, and the real koi goes on from there.

- The count is real: the two fonts (20 %), the pictures of the first two and a
  half screens (35 %) and the koi (45 %, `onKoiProgress` in
  `components/effects/koi/page/loading-progress.ts`). Without real graphics the koi count as
  ready at once.
- `climb.ts` turns that into a share: only up, no jumps, at least 1.6 s, at most
  8 s. It stops at 97 % until everything is here; from 98 % on the koi escapes. A
  timer in the HTML opens the page after 9 s even if the scripts never arrive.
- `ring.ts` draws, as text in the page, so it moves before any other file is
  here. `koi-picture.ts` is a photo of the real koi (webp, 13 KB), bent along its
  way in thin strips. Take a new photo when the skin of the koi changes. Its
  length is that of `World.fit`, and `arrival.test.ts` keeps the two equal.
- The hand-over: `ring.ts` tells `window.loaderKoi` where the spine is, and the
  pond (`koi/world/arrival.ts`) lays the real koi exactly under it, tick by tick. The
  photo fades once the ring has passed it, and the real koi swims on with the same
  speed. If the pond is late the photo swims off the top instead.
- The page underneath is complete and painted from the start, so search engines
  and the largest-paint score see it. Not shown again in the same session, with
  reduced motion or without scripts.

## The wireframe

`components/effects/field`, in one worker, started after the first paint. There
is no smoke in the header or the footer: Edward found it too busy.

| File | What |
|------|------|
| `field.ts` | `Field`: the loop, the pointer and the scroll. It is asleep, awake or lost (the graphics card went away). |
| `pond.ts` | `Pond`, a `Field` with a graphics card: what moves when, how strong it is on the way down, what a slow device gives up. One drop opens it, and a resting finger rings now and then. |
| `cloth.ts` | `Cloth`, a `Field` without a graphics card: only the gold lines. |
| `touches.ts`, `stroke.ts`, `hand.ts` | The finger, the koi and the drops as plain numbers: the path they went, cut into steps, and what each step does to the water. No canvas in here. |
| `surface.ts`, `smoke.ts` | The water's height and slope, and the ink with the current that carries it. |
| `light.ts` | The shader that lights both as one thing. |
| `wireframe.ts`, `noise.ts` | The gold lines as cloth on springs. Scrolling shoves them, and without real graphics the pointer too. |
| `brush.ts`, `ribbons.ts`, `strips.ts` | `strips.ts` draws strips of triangles. A brush mark and a gold line are two descriptions of one. Neither shows behind the navigation bar. |
| `open-field.ts`, `worker.ts` | Pick `Pond` or `Cloth`, and pass on what the page says. |
| `live-layer.ts`, `layer.ts`, `place.ts` | The page's side: what it tells the worker, the still picture, and where on the page the reader is. |
| `replay.test.ts` | One visit with a fixed clock, dice and size, on a computer and a phone. Every number sent to the graphics card is summed by name. After a wanted change run it with `-u` and read the difference. |
| `signal.ts` | Tells the koi and the opening whether this device has real graphics, and carries the koi's positions back so the lines part around them. |
| `speed-test.ts` | Times a small drawing job. Over 14 ms, five times in a row, means no real graphics card, so no koi. Past 120 ms it does not ask twice. |

- It stops when the tab is hidden and once the reader has left the hero. Reduced motion
  gets one still drawing.
- To see the page as on a real graphics card, run
  `localStorage.setItem('field-force', 'yes')` and reload. The console says which
  renderer runs.

## Koi, the fall and the dragon

`components/effects/koi`. A koi swims beside the reader and bends the words it
passes, with a few smaller ones around it. The water grows into a waterfall halfway down (`components/sections/falls`,
between "X's algorithm" and "More projects"). There the page holds still for
eight screens of scroll, and the scroll drives the change: the same koi climbs
against the water, its body grows longer, whiskers, antler buds, legs and mane
come out of it, and it coils into the dragon. Scrolling back undoes every step.
After it the dragon flies along the rest of the page with the reader, to the very
end.

The koi that leads and the dragon are one animal. No second fish or dragon is ever swapped in, and nothing is
cross-faded: `body/animal-body.ts` holds one body, and `body/growth.ts` says how far each part
of it has grown.

### The files

The folders, what each may import and the test to run: [dragon-map.md](dragon-map.md).
The words: [dragon-glossary.md](dragon-glossary.md).

| File | What |
|------|------|
| `index.tsx`, `page/open-pond.ts` | Start and stop, food by click or tap. The code is only downloaded after the gold lines report real graphics (`field/signal.ts`). |
| `page/loading-progress.ts` | `onKoiProgress(listener)`: how far loading is, 0 to 1. Reaches 1 at once for visitors who get no pond. |
| `page/pond-life.ts` | One frame: live through the ticks, read the page, draw, tell the gold lines. Also lays the page, and gives up detail on slow devices. |
| `page/page-pieces.ts` | The words, thin lines, light sections and films of the page: where they are, and which of them the water bends now. |
| `page/stirred-water.ts`, `page/river-view.ts` | What stirs the surface and which places stay wet; how much river and fall there is to see. |
| `page/window-now.ts`, `page/feeding-taps.ts` | The window as one frame finds it, read once. Which clicks and taps are food. |
| `world/world.ts` | The whole story, with no page in it, so tests can run it. An `activity` says what the animal is doing: `swim`, `scene`, `fly`, `home`. It holds the state and hands each part to the file below that owns it. |
| `shared/water-effects.ts` | One tick, and what the world asks of the painter. |
| `world/pilot.ts` | Flies the dragon over the page and picks his way: dive, food, dance, back into the window, roam. |
| `world/diving.ts`, `world/inward-stroke.ts`, `world/staying-in-window.ts`, `world/koi-in-window.ts` | The dive along with a fast page, the stroke inward after it, and what keeps the dragon and the koi in the window. |
| `falling/way-home.ts`, `falling/story-step.ts` | His flight back onto the fall path, and how far the story may move in a tick. |
| `eating/meal.ts` | All the food: dropped, drifting, between the jaws, gone. |
| `swimming/shoal.ts` | The other koi, how many and where. |
| `world/climbing-world.ts` | The same story when the reader comes to the fall from below. `fallStretchOf` gives it a `travel` below 0. |
| `page-parts/covers.ts` | Which words are behind a headline that waits under the bar. |
| `body/animal-body.ts`, `body/strand-plans.ts`, `body/strand.ts`, `body/short-hair.ts` | The one body: its spine and head, and everything soft that hangs on it. |
| `body/along-line.ts` | Reading a line between two of its rows, its direction, and straightening a fold. |
| `body/wind.ts` | The wind once he is out of the water: air on a grid of about 760 cells over the window that flows round his body. 0.06 ms a tick. Hair, whiskers and fur read it where they are. |
| `swimming/swimmer.ts`, `swimming/swimming-body.ts`, `swimming/tail-rhythm.ts`, `swimming/trail.ts` | How the koi swims: its mind, a chain of joints with weight, the muscles' clock, what the head did where. |
| `flying/flight.ts`, `motion/smooth-path.ts` | The dragon over the page, and a designed path for the ending. |
| `eating/chewing.ts` | One meal in the air: jaws, leap, shake, toss, chewing, the lump in the throat. |
| `page/page-layout.ts` | Where words, pictures, people, river and fall stand on the page. |
| `page/floating-media.ts` | The films, photos and buttons that lie on the water. |
| `water/touched-areas.ts` | Boxes round a body, and where its skin stirs the water. |
| `flying/scroll-dive.ts` | When the page runs so fast that the dragon dives along, and which way. `motion/window-lag.ts` says how far anything may lag behind the window. |
| `flying/roaming-path.ts`, `flying/body-crossing.ts` | The line the dragon draws while the page moves slowly, and how it rolls over its own body. |
| `dancing/dance.ts`, `dancing/dance-moves.ts` | His dragon dance (múa rồng) while nobody scrolls. `dancing/dance-moves.ts` holds every move as a few strokes drawn from ranges, `dancing/flow.ts` is how he feels, `dancing/dance.ts` picks what follows, and `Flight.follow` flies it. |
| `flying/flying-area.ts` | Which part of the window he may fly in: round the last words, off the people, or all of it. |
| `eating/food-planner.ts` | How the dragon reaches food: one turn, one rush, one bite. |
| `flying/empty-space.ts` | Where the page is empty, and how to stay there. |
| `water/river.ts`, `water/water-strokes.ts`, `water/water-shaders.ts` | How fast the water runs, and its strokes, foam and spray. |
| `water/stroke-tables.ts`, `water/flung-water.ts` | Where each stroke stands, and the drops and wind in the air, as plain numbers. No canvas in here. |
| `water/passes.ts`, `water/shared-shaders.ts` | Every way to draw into a picture, and the shader functions that more than one shader uses. |
| `water/pond.ts`, `water/pond-shaders.ts` | Puts it all on one canvas: water, ink, bodies and their shadow, words and films. |
| `water/water-surface.ts`, `water/film-pictures.ts` | The travelling wave with the loose ink on it, and the copies of films and photos the card has. |
| `water/lens.ts`, `water/lens-tubes.ts`, `water/lens-shaders.ts` | Bodies as solid lenses: two small maps of where the page is bent. |
| `water/print-shaders.ts` | Words, thin lines, films and photos, seen through the lens, in whichever ink can be read. |
| `page-parts/find-words.ts`, `page-parts/border-lines.ts` | Finds the text blocks and the thin lines of the page. |
| `page-parts/word-pictures.ts`, `page-parts/letter-pen.ts` | Takes pictures of the text, each letter where the page has it. |
| `page-parts/under-water.ts` | Hides the real words and lines while the pond draws them. |
| `drawing/graphics.ts`, `drawing/brush.ts` | Small WebGL helpers, and the brush: bristles and wet wash in one texture, worked out once. |
| `page/frame-rate-judge.ts`, `page/motion-log.ts` | Watches frame times and asks for less detail; prints numbers when `pond-log` is on. |

### The change into the dragon

All sizes are in pixels of a sheet 2688 by 1520.

| File | What |
|------|------|
| `falling/fall-story.ts` | Every change and its slice of the scroll (`SLICES`). Tune the timing here. |
| `falling/fall-drawing.ts` | The drawing: every place of the finished pose and the climb, as one even line of rows. |
| `falling/fall-path.ts` | The one path, from the foot of the fall to the finished pose. The head rides it, and every part of the body lies where the head has been, like a train. |
| `falling/fall-scene.ts` | One number (the scroll) in, the whole pose out. |
| `falling/fall-camera.ts` | Where the window stands on the sheet at every moment, planned once for its size. |
| `falling/rail-join.ts` | How he comes onto the path from his own swimming or flying, without a leap. |
| `body/growth.ts` | What a koi has, what a dragon has, and how wide the body is along its length. |
| `body/leg.ts`, `body/leg-skeleton.ts`, `body/leg-drawings.ts` | One leg mesh used four times, on joints with limits (`LIMITS`), and the four legs as they were drawn. |
| `body/body-legs.ts` | How the four legs row in the air and keep off the body. |
| `drawing/skin-shaders.ts`, `drawing/hair-shaders.ts`, `drawing/shader-parts.ts` | The one brush: every shader of body, head and legs, of fins, hair and food, and what they share. Light only decides between paint and bare ground. |
| `drawing/animal-painter.ts` | Three.js draws the animals into a picture. It shares the canvas and the graphics context with the water. |
| `drawing/painted-animal.ts`, `drawing/painted-food.ts` | What one animal is painted from and how its parts are posed between two ticks, and the food, which is painted last because it lies over all of them. Hair and food do not hide what is painted after them. |
| `drawing/painter-shapes.ts`, `drawing/painter-strokes.ts`, `drawing/painter-materials.ts` | The meshes, the list of soft strokes (fins, whiskers, mane), and how a shape becomes a mesh. |
| `drawing/packed-shapes.ts` | Packs and unpacks the baked meshes. |

- The two meshes come from Blender (`lib/scripts/beast/head.glb`, `leg4.glb`).
  After a change run `bun lib/scripts/beast/bake.ts`. It writes
  `public/pond/dragon-head.bin` and `dragon-leg.bin`, 326 KB together. Every
  corner of the head also has a home on the head of the koi, so it grows out of it.
  The head is hollow and open where the neck was cut off. From below we see its far
  wall, which `HEAD_FRAGMENT` paints as skin (`isInside`). No test sees that: look at him rolled over.
  `lib/scripts/beast/bake.test.ts` bakes them again and compares them with the committed files.
- `falling/fall-scene.test.ts` checks 200 steps of the scroll: one spine without gaps, length
  only by growth, the body on the path of the head, no bend tighter than 1.2 body
  widths, four legs with four claws and natural joints, no foot inside the body,
  and the same picture on the way back.
- To look at any moment from close by, build `lib/scripts/beast-bench/look.ts`
  with `bun build`, call `load(head, leg)` with the bytes of the two files, then
  `show({ at, width, height })`. With
  `air: { roll, yaw, nod }` it shows the head in flight. The still for reduced motion is `at: 0.915`.

### How it moves

- The koi is a chain of 20 joints. A travelling wave of muscle bends it, the water
  resists each joint far more sideways than lengthways, and the way it goes comes
  out of that. The numbers in `TUNE` (`swimming/swimming-body.ts`) were found by search.
- The current is a force on every joint. The koi always faces against it and holds
  its place on screen by swimming hard enough.
- In the falls the scroll says where the animal is, smoothed over about a tenth
  of a second. Time only adds breath: tail beats, swinging mane, water that pulls
  the fins down.
- Over the page the dragon's head has weight. It turns at most 2.5 radians a second
  (`FASTEST_TURN`), by the shorter side, and its back stays up.
- The head has its own roll (`headRoll` in `flying/flight.ts`), faster than that of the body, and
  the neck takes up the difference. `FACE` says how it is held, so the reader sees an
  eye and the open jaw. A test allows a third of a second without an eye in view.
- Food is reached by one rule (`courseToFood` in `eating/food-planner.ts`): the shorter of the two
  turns that put it straight ahead, then a rush faster than he ever cruises, jaws open. For
  food he turns twice as nimbly (`WHIPS`). A piece that needs more than 225 degrees is passed
  first, and he comes back to it (`wayPast` in `shared/turn-onto.ts`). Food out of the window
  is let go. While more food waits he chews on the run; the last of a series is a feast,
  flown slowly with the jaws well inside the window.
- Every bite makes him a quarter of what is left bigger, up to 1.6 times
  (`eating/appetite.ts`). A well-fed koi becomes a bigger dragon.
- `flying/empty-space.ts` maps where words, pictures and the people of the footer stand. The
  dragon steers through the empty parts. Where it does
  cross words it keeps its full ink: the words give way.
- The world is the page, and at reading speed the dragon goes along with the window
  softly (`motion/window-lag.ts`): a little late, and never more than 16 % of its height.
- Above 550 px a second (`STARTS`) it lives in the window instead. It turns in one
  tight bend, at most 13 radians a second (`DIVE_TURN`), and goes in one straight
  vertical line, head first, the way the reader goes, up or down alike. The head is at
  63 to 73 % of the height going down and 37 to 28 % going up. It flies as fast as the
  page runs, up to 9000 px a second, and the body is taken back by the same amount, so
  it hangs straight behind. Below 220 px a second (`STOPS`) it brakes for half a
  second, in one curve, into its usual flight.
- The flight does not care which way the page is read. The story does: the koi lives
  above the fall and the dragon below it (`storyProgressAt`, `waterHeightOf` in `world/world.ts`). A page that is
  read from the bottom up has to turn that round.
- While the page moves slowly he looks two thirds of a second ahead (`FORESIGHT` in `world/staying-in-window.ts`)
  and turns before he is far out. In his dance his head may be out for a second.
  Nothing pushes him back. If all of him is gone he turns for the middle and hurries
  (`noteWhetherOutside` in `world/staying-in-window.ts`, `turnBack` in `world/pilot.ts`). In a dive, and over the footer on a phone, he is held inside (`holdHead`). A dive that starts at a side turns on the spot there: the air takes back what he flies outward, and he slants in until a whole head fits (`roomAside`, `leanIn` in `world/diving.ts`).
- When the page stops after a dive he swims one wide stroke to the far side of the window (`world/inward-stroke.ts`), and only then joins his line again. Straight back to the line made him cross his own body half of the time.
- The koi drifts and is taken along by the window the same way. In the story the head
  goes at most 86 px a tick (`STRIDE`), so a flick of 2000 px has caught up within half a
  second. A flick over the whole fall takes 1.4 s down, and about 2.7 s up: flying home,
  then the change backwards.
- More than three windows in one tick is a link or a reload, not a wheel (`JUMP`).
- Bodies are drawn between two ticks, but the window is at the last one. So they are
  drawn in pixels of the window, not of the page
  (`ahead` in `water/pond.ts`), or they would shake at high speed.
- `flying/scroll-dive.test.ts` flicks the wheel by 500 to 9000 px, down, up, and back.
- The same seed gives the same life. Steps are fixed.

### Loading without a freeze

- The fall path, the map of the page and the words are laid in slices (generators),
  with `breathe()` between them.
- Shaders are compiled in the background (`KHR_parallel_shader_compile`) and asked
  for only once they are ready (`shadersReady`, `Painter.ready`). Nothing calls
  `checkFramebufferStatus` or reads a result right after linking.
- `drawing/card-worker.ts` asks the graphics card until it answers at once a few times in a
  row. Only then does the page open its own context (`cardAnswers`), because that
  call blocks for as long as the card is busy with somebody else, such as the smoke.
- The meshes are fetched while the code still loads. `life.rehearse()` paints one
  unseen frame of every activity, so the first real one is not slower.

### How the words and films bend

Near a body, a block of text gets `data-under-water`, which makes its letters
transparent, and the canvas draws the same letters in the same place, bent. The
real text stays in the page: it can be selected, read aloud, clicked and indexed.
Thin lines (borders) work the same way with `data-under-lens-top` and `-bottom`.

Three things bend the page. All are in page pixels and say where to look instead
(`lensAt` in `water/lens-shaders.ts`):

| Map | What |
|-----|------|
| `wrap` | The round skin. Letters under a body lie on the tube: larger along the middle, squeezed at the edges, carried along with the scales. It is zero at the edge, so no stroke is ever cut. |
| `pull` | The page close by, drawn a little toward the body. It closes behind it in about 0.8 s. |
| `waves` | The travelling wave. A click sends out one ring, a body sends out fine crests along both flanks (`CREST` in `water/touched-areas.ts`). High waves are pressed, so ten clicks do not add up. |

- The body is always at full strength. Nothing fades it, and nothing is laid behind
  words. On its paint the letters take the colour of the ground (`print`); only
  scales within 2 px of a stroke make room.
- Letters are drawn at twice the sharpness of the screen, and stand on the same
  pixels as the browser's own (`layoutGrid` in `page-parts/letter-pen.ts`). Only a canvas inside the page draws them as thin
  as the page does.
- The ground of a light section is its real background colour, read from the page.
- Films (two at a time) and photos (eight) are drawn into the canvas from their own
  element, only where they are bent. A body covers them; they bend beside it. A photo is
  unpacked from its file: from the element, the browser would unpack it on the page's time.
- A frame reads all of the page first and only then hides words and moves the canvas.
  The other way round the browser lays the page out twice.
- `COMPOSE` takes its derivatives before any early return: after one, the card can no
  longer tell them.

The two photos near the end (`components/ui/water-photo`) each have a hidden video
that plays the photo itself.

- `data-floats`: marks photos, films and buttons, so bodies bend them or keep off.
- `data-tone="light"`: a cream section, so ink is black there.
- `data-no-food`: clicks here do not feed. Links, buttons and fields never do.
- The digits in both font files are the lining ones, because a canvas cannot ask
  for them.

### The end

A second after the last scroll the dragon dances (`dancing/dance.ts`), as in a múa rồng.
No list is worked through. What he does next follows from his speed, the room ahead, his energy
(it grows while he glides, tricks spend it) and what he did lately: never one of the last three
moves again. He looks at twenty ways into every move he feels like and takes the one that turns
least, stays in the window and leaves the words free. He only stares, shakes or chases his tail
where his whole head is in sight. Beside the king he has the whole window, and crosses him fast. His back keeps to
the inside of the bend, as a plane in a loop, so every loop is a flip. Moves are measured in
halves of the window's shorter side, so they fit any screen, and the bend ahead sets the
speed (`DANCE_TURN`). A scroll ends it. Food breaks it off at once. At "Let's connect" he has moves of
his own (`MOVES_ROUND_WORDS` in `dancing/dance-moves.ts`): fast laps round the words, changes of
direction, a burst right through them, and a shake as the finish. Those words are a button: the contact links open under them, and the footer
has the same list (`contactLinks`). Where its way crosses its own body the head
rises over it (`flying/body-crossing.ts`). The two legs of a pair sit at one place and row together. Beyond
the words it stays with the reader over the footer: `page/page-layout.ts` measures `floor`, where
the last picture begins, and `peopleIn`, the part of it that must stay free. Clicks
in the footer never feed.

### One background at a time

The wireframe only runs at the top. As the reader leaves, the lines fade. Below that
it does no work.
`?back=water` shows the page with water from the very top instead.

### Switches

| Switch | What |
|--------|------|
| `localStorage 'pond-log' = 'yes'` | Prints frame times, script times and motion numbers every 240 frames. |
| `localStorage 'field-force' = 'yes'` | Runs without a graphics card. |
| `bun lib/scripts/pond-bench/build.ts bench.html` | One page with one swimmer, sliders, the forces of the water and scroll traces. |

### Who gets what

- Reduced motion, forced colours or no real graphics: no koi, nothing downloaded,
  and a still picture of the finished dragon (`public/pond/dragon.webp`).
- A slow device first gets a less sharp pond, then less water, then one fish, then
  no pond.
- Phones get one companion fish instead of three, a smaller animal and a camera that keeps all of it in the window.

## The end of the page

`components/layout/site-footer`. A black sky with the links in it, over one
engraving: King Baldwin IV, masked, thinks over a game of chess by an oil lamp.
The chair across from him is empty. Four more scenes take turns with it: the
parley at Kerak, Saladin walking around the cross in the floor, Saladin setting
the fallen cross upright, and Baldwin raising his hand.

| File | What |
|------|------|
| `index.tsx` | The links and the copyright line. Server rendered. |
| `scene.tsx` | Loads the drawing 1200 px ahead. Over 32 seconds (60 with the petals) the view moves slowly closer while the drawing goes from `black` through `night`, which is blue, to `gold`, then the next one comes in through a veil. It waits while nobody looks. A later visit opens on the next scene. One `Show` says where it stands: far, loading, resting, crossing, uncovering or faded. |
| `scenes.ts` | The five scenes in their order, their pictures, and which one a visit opens on. |
| `painted.tsx`, `canvas.ts`, `tones.ts`, `screen.ts` | What every canvas here shares: one clock for each picture (`everyFrame`), one way to fit a canvas to its box, the ink and paper of the picture as its light is now, and wide or tall. |
| `crossing.ts`, `veil-paint.ts`, `veil-ways.ts` | From one scene into the next, each in its own way: into the flame and out of the dust, into the window and out among petals, behind a cloak, through the light of the cross, and from the glint on the mask to the lamp. `PASSAGES` holds the spot the eye goes to on each drawing. `veil-ways.ts` has one shader for each way, `veil-paint.ts` the part they share. One clock. Without WebGL the scenes fade. |
| `scene.module.css` | The window on the drawing, and the slow move and the light over it. |
| `details.tsx`, `details.module.css` | What moves on each still, placed in percent of the drawing: the flame of the lamp and its light, the flag and a spark on the mask, dust in gusts and the candle in the castle window, motes in the light. Code, not film. One version for every screen: only the place on the drawing differs between the wide and the tall one. |
| `petals.tsx`, `falling.ts`, `flight.ts`, `petal-paint.ts`, `fallen.ts` | Petals fall around the cross, land softly and stay as they landed; for each one that lands a new one comes from above. They wait until the drawing is decoded. The floor starts empty, only what the visitor saw fall lies on it, and a reload sweeps it. `falling.ts` knows who is in the air and who lies, `flight.ts` the way down, `fallen.ts` where each petal lies. Two canvases of one size, floor and air, share one painter: a landing petal is drawn into the floor with the strokes it had in the air, so no pixel changes. 90 petals are in the air on the wide drawing, 45 on the tall one. After petal 3400 the first falls again, onto its own place, so memory stays flat and nothing vanishes. Another scene, a resize or a scroll away keeps them all; nothing falls unseen. Reduced motion: 90 petals lie still. The `around-*.avif` drawings have no petals of their own. This scene stays 60 seconds, so one sees the floor fill. |
| `cloth.ts`, `smooth.ts`, `flag-net.ts`, `flag-shader.ts`, `flag-paint.ts` | The flag of Jerusalem, all of it in code. `cloth.ts` is a net of 24 x 17 points that wind, gusts and weight pull on. Five ties hold its upper half on the pole; the lower corner there has only a slack cord, so it swings away and falls back. No thread gets longer than 5%. The threads run 9 million times a minute, so `shift` moves a point in place and makes no `Vector`. `smooth.ts` rounds the net off for the eye, `flag-net.ts` lays the cords after its points. `flag-shader.ts` draws linen, cross and shadows as ink lines that lie on the cloth. The `baldwin-*.avif` drawings have a bare pole. Reduced motion gets one calm picture of the same cloth, and `flag-black.webp` is there only where WebGL is not. |
| `dust.ts`, `wind.ts`, `dust-paint.ts` | Dust as wind really moves it: gusts with quiet between them, sand that hops only above a certain wind, fine dust that curls up behind the hooves and thins out, seen where the light falls. 0.06 ms a tick. `wind.ts` knows the gusts. |
| `gl.ts` | `Brush`, the one WebGL program on a canvas of flag, dust and veil. |
| `numbers.ts`, `vector.ts`, `step-clock.ts` | The sums they share. `noiseBetween` is the noise of the wind in the flag and of the ribbons of dust. `StepClock` cuts time into even steps, and counts a long pause as a short one. No simulation here knows a canvas or the page: dice and seconds are handed in. `recordings.test.ts` holds what each of them does, number by number. |
| `public/footer/*.avif` | The drawings, 2560 x 1440. Each scene in `night`, `black` and `gold`. `chess` is without the flame. `-tall` is the same scene, 1320 x 2347, for windows under 600 px, where it lies behind the links. Only the scene on screen is loaded, and the next one as it comes. |
| `public/footer/flame.webp` | The flame alone, so that it can move. |

- One or two things in a scene. Busy pictures show their mistakes.
- Scenes are drawn from the frames of the film, never from memory.
- One colour when you squint, whatever the shade: `night` is blue out of `#0a0a08`, ivory lines, and gold
  on the lamp only. The top 42% of the drawing rises slowly out of the black of
  the page, so there is no edge.
- Only opacity and transform move. Reduced motion: the flame and the view stand still, the drawing
  stays in `night`, and the scene changes only between visits.
- The pond lies over it, but the dragon steers beside the people
  (`peopleIn` in `components/effects/koi/page/page-layout.ts`). Every scene must keep them in the
  left half.

## Project scenes

`components/sections/projects`: `tower-scene`, `rizzcode-scene`,
`algorithm-scene`. The scroll moments are CSS only (`animation-timeline`), in
`scenes.module.css`. A browser without them, or with reduced motion, shows each
scene finished.

### The feed

X's algorithm is told as a timeline: posts run past, four are filtered out with
the reason on them, the rest are ranked, nine stay.

| File | What |
|------|------|
| `feed-posts.ts` | The invented posts, their rank and how many lines their text takes. Every handle is longer than the 15 characters X allows, so none can belong to a person. |
| `feed-places.ts` | Where each post stands after each step, as CSS sums. |
| `feed.tsx`, `feed-art.tsx` | The markup, the drawn avatars and the two photos (`public/feed`). |
| `feed.module.css` | X's dark theme and the scroll animation. |

When you change a text, count its lines again at 600 px and at 390 px. Name every
animation in its `animation` shorthand: without a name the CSS minifier drops
`linear both`. The column has `data-floats`, so the koi swim under it.

## The chat

`components/ui/ai-assistant`. The button is a speech bubble in one stroke of ink
with the dragon’s eye in it (`eye.tsx`). The dragon is the one who answers.

`app/api/chat/route.ts` takes the question, `lib/chat` answers it.

- `knowledge.ts` turns `portfolio.ts`, `readme-facts.ts` and `about-edward.ts`
  into notes and picks up to six for the question. Add README facts by hand in
  `readme-facts.ts`.
- `about-edward.ts` is what Edward said about himself in public posts, each fact
  with its post. No public post, no fact.
- `reply.ts` holds the rules. A reply with a number that is not in the notes, or
  that speaks as Edward, or that gives a reason for a ranking he never made, is
  refused. It gets one retry, then an honest "I don't know".
- Model: `gpt-6-luna` in `lib/integrations/chat/providers.ts`. Kimi is a backup
  when its key is set.
- Limits: 20 questions a minute, 500 characters in, 700 out (`limits.ts`).
- A failed call logs `[chat] ... failed: <code>` and the visitor reads that the
  dragon is asleep, with an email link.
- `bun run ask:dragon` asks the real model 15 questions. Needs `OPENAI_API_KEY`.

## The icon

`app/icon.svg`, `app/favicon.ico` (16, 32, 48), `app/apple-icon.png` (180) and
`public/icons` for the manifest: an E made of three of the gold lines.

## Fonts

All fonts are files in `public/fonts`, each with its licence, loaded by
`lib/styles/fonts.ts` through `next/font/local`. The build never contacts Google.

| Font | Weights in the file | Characters |
|------|---------------------|------------|
| Cormorant Garamond | 300 to 400, variable | Latin, Vietnamese |
| Syne | 400 to 600, variable | Latin. Syne has no letters such as `ạ`, `ế` or `ư`, so those use the system font. |

To use a weight outside these ranges, rebuild the file from the Google Fonts
source with `fonttools varLib.instancer` and `pyftsubset`.

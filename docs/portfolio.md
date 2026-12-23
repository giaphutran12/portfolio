# The portfolio page

## Change the words

Everything the page says about Edward lives in `lib/content/portfolio.ts`: jobs,
projects, links, dates, skills, other experience. The page and the chat dog both
read that file, so one edit updates both. Sanity is not read by the page.

`**bold**` and `[label](url)` work inside summaries, details and job points.

## Clips, films and pictures

The build picks the first one it finds for each project (`lib/content/demos.ts`):

1. `public/demos/<slug>.mp4` and `.avif`: a new silent demo clip, 1600x1000,
   8 to 15 s, under 4 MB. Drop the files in and rebuild. No code change.
2. `public/films/<slug>.mp4` and `.avif`: Edward's own film with sound, made
   small from `public/project-videos`. The page adds a sound button.
3. `currentPicture`: a still.

`components/ui/demo-clip` shows the poster first, asks for the video within 500px
of the screen, plays it at 40% visible and pauses it out of view. Reduced motion
or data saver: the poster only.

To make a film small:

```bash
ffmpeg -i in.mp4 -vf "scale=960:600:force_original_aspect_ratio=increase,crop=960:600,fps=24" \
  -c:v libx264 -crf 31 -tune animation -pix_fmt yuv420p -c:a aac -ac 1 -b:a 56k \
  -movflags +faststart public/films/<slug>.mp4
```

## The opening

`components/layout/opening`. The first visit in a session starts with a count to
100 and one brush stroke that fills.

- The count is real: the two fonts (20 %), the pictures of the first two and a
  half screens (35 %) and the koi (45 %, `onKoiProgress` in
  `components/effects/koi/progress.ts`). Without real graphics the koi count as
  ready at once.
- `climb.ts` turns that into the number on screen: only up, no jumps, at least
  1.6 s, at most 8 s. A timer in the HTML opens the page after 9 s even if the
  scripts never arrive.
- The page underneath is complete and painted from the start, so search engines
  and the largest-paint score see it. Not shown again in the same session, with
  reduced motion or without scripts.
- `hairs.ts` is the stroke, hair by hair.

## The wireframe

`components/effects/field`, in one worker, started after the first paint. There
is no smoke in the header or the footer: Edward found it too busy.

| File | What |
|------|------|
| `wireframe.ts` | The gold lines as cloth on springs. The pointer, scrolling and anything marked `data-pushes-field` shove them. |
| `ribbons.ts` | Draws the lines. |
| `plain.ts` | Draws the lines without WebGL. |
| `signal.ts` | Tells the koi and the opening whether this device has real graphics, and carries the koi's positions back so the lines part around them. |
| `speed-test.ts` | Times a small drawing job. Over 14 ms means no real graphics card, so no koi. |

- It stops when the tab is hidden and below the top of the page. Reduced motion
  gets one still drawing.
- To see the page as on a real graphics card, run
  `localStorage.setItem('field-force', 'yes')` and reload. The console says which
  renderer runs.

## Koi, the fall and the dragon

`components/effects/koi`. Koi swim over the page and bend the words they pass.
The water grows into a waterfall halfway down (`components/sections/falls`,
between "X's algorithm" and "More projects"). There the page holds still for
6.6 screens of scroll, and the scroll drives the whole legend: the koi climbs
against the current, slips back, leaps, is struck by lightning and turns into the
dragon. Scrolling back undoes every step. After it the dragon flies down the page
with the reader and ends in ink round "Let's connect".

### The files

| File | What |
|------|------|
| `index.tsx`, `run.ts` | Start and stop, food by click or tap. The code is only downloaded after the gold lines report real graphics (`field/signal.ts`). |
| `life.ts` | Joins the world to the page: words, films, sections, what is wet, how much detail. Makes the falls section long while the pond is open. |
| `world.ts` | The whole story, with no page in it, so tests can run it. A `beat` says what the leader is doing. |
| `rope/` | The one creature. See below. |
| `swimmer.ts`, `body.ts`, `rhythm.ts`, `trail.ts` | A koi of the pond: its mind, a chain of joints with weight, the muscles' clock, what the head did where. |
| `flight.ts`, `ride.ts` | The dragon over the page, and a designed path for the ending. |
| `room.ts` | Where the page is empty, and how to stay there. |
| `river.ts`, `gorge.ts` | How fast the water runs, and the shape of the fall, drawn in shares of its box. |
| `figure.ts`, `anatomy.ts`, `limbs.ts`, `strands.ts`, `sculpt/`, `easel.ts`, `shaders.ts` | The small koi of the pond, and how they are inked. |
| `water.ts`, `water-shaders.ts` | Drawing the water, the cliffs, foam, drops and mist. |
| `pond.ts`, `pond-shaders.ts` | Puts it all on one canvas: the surface that bends things, loose ink, words, films, the camera over the water. |
| `judge.ts` | Watches frame times, asks for less detail, prints numbers. |

No library, no image of a creature, no code from other projects.

### The one rope

Koi and dragon of the falls are one body on one spine (`rope/rope.ts`, 384 links).
Nothing is cross-faded. All sizes are in pixels of a drawing 2688 by 1520.

| File | What |
|------|------|
| `story.ts` | Every change and its slice of the scroll (`SLICES`). Tune the timing here. |
| `pose.ts` | How the finished dragon lies: place, thickness, roll and light along the spine. |
| `stage.ts` | One number (the scroll) in, the whole picture out: the line, the camera, the look. |
| `dragon.ts` | Dresses the rope: fin, legs, head, and the fins of the koi. |
| `leg.ts`, `leg-mesh.ts` | Four legs, two pairs. Bones of fixed length on joints with limits (`LIMITS`), then skin. |
| `head-drawing.ts`, `head.ts` | The head as strokes drawn by hand in code, how they bend from koi to dragon, and the springs of mane, beard and whiskers. |
| `fins.ts`, `ink-mesh.ts`, `bolt.ts` | The jagged fin, flat ink strokes, lightning. |
| `airborne.ts` | The same rope, laid along the way the head flew. |
| `painter.ts`, `*-shaders.ts` | Drawing. Scales and belly plates are laid along the spine in the shader, so they stay on the skin as the body grows. |

- `rope.test.ts` checks every half percent of the scroll: four legs, natural
  joints, constant lengths, no foot inside the body, no crossing before the body
  goes behind itself, and the same picture on the way back.
- A foot that comes too near the skin in flight is turned away (`keepOff`).
- `bun build lib/scripts/rope-bench/bench.ts` gives a page script with
  `show({ at, width, height, leg })` to look at any moment or leg from close by.

### How it moves

- A koi of the pond is a chain of 20 joints. A travelling wave of muscle bends it,
  the water resists each joint far more sideways than lengthways, and the way it
  goes comes out of that. The numbers in `TUNE` (`body.ts`) were found by search.
- The current is a force on every joint. A fish holds its place on screen by
  swimming hard enough against it.
- In the falls the scroll says where the creature is, smoothed over about a tenth
  of a second. Time only adds breath: tail beats, swinging mane, a slow drift.
- Over the page the dragon's head has weight, builds speed in a dive, spends it in
  a climb and swings wide. The body runs through the same track.
- `room.ts` maps where words and pictures stand. The dragon steers through the
  empty parts. Behind words its ink drops to a fifth, behind pictures it is gone
  (`Calm` in `pond.ts`). The page's words always win.
- The world is the page. Scrolling moves the window, never a body. While the falls
  hold still, the water is behind the page by `heldAt` (`world.ts`).
- The same seed gives the same life. Steps are fixed at 60 a second.

### Ink

- `paperAt` tells every pixel if it lies on a cream or a black section, for the
  small koi and loose ink. The dragon keeps its own light and dark on both.
- The brush (`brush.ts`) is worked out once at the start: bristles, wet wash,
  paper and scales in one texture.
- The rock face is painted once into a picture. The water is painted live.
- `public/pond/head.bin` is the baked head of the small koi. After a change in
  `sculpt/` run `bun lib/scripts/sculpt-koi.ts` (about a minute).

### How the words and films bend

Near a body, a block of text gets `data-under-water`, which makes its letters
transparent, and the canvas draws the same letters in the same place, bent. The
real text stays in the page: it can be selected, read aloud, clicked and indexed.
Words always stay on top. A playing film near a body is drawn into the canvas from its own element,
only where the surface moves, at most two at a time.

The two photos near the end (`components/ui/water-photo`) bend the same way. The pond
only knows playing films, so each photo has a hidden video that plays the photo
itself: no second effect, no extra file.

- `data-floats`: bodies pass below this element (photos, buttons, still films).
- `data-tone="light"`: a cream section, so ink is black there.
- `data-no-food`: clicks here do not feed. Links, buttons and fields never do.
- The digits in both font files are the lining ones, because a canvas cannot ask
  for them.

### The end

"Let's connect" is the last water. The footer lies over the pond and fades it out.
`life.ts` measures two lines: `floor`, where the water ends, and `picture`, where
the king comes into view. Fish stay above the floor. The dragon does its last
flight (about six seconds) when the words are on screen. When the picture comes
in first, it takes the short way: straight into the words and gone within about a
second. When the footer covers the whole screen the pond draws nothing. Clicks in
the footer never feed.

### One background at a time

The wireframe only runs at the top. As the reader leaves, the lines fade. Below that
it does no work.
`?back=water` shows the page with water from the very top instead.

### Switches

| Switch | What |
|--------|------|
| `?pond=a`, `b`, `c` | Ink wash (default), shadow, woodblock. |
| `NEXT_PUBLIC_POND_COMPARE=yes` | A small a/b/c switcher in the corner. |
| `localStorage 'pond-log' = 'yes'` | Prints frame times, script times and motion numbers every 240 frames. |
| `localStorage 'field-force' = 'yes'` | Runs without a graphics card. |
| `bun lib/scripts/pond-bench/build.ts bench.html` | One page with one swimmer, sliders, the forces of the water and scroll traces. |

### Who gets what

- Reduced motion, forced colours or no real graphics: no koi, nothing downloaded,
  and a still picture of the finished dragon (`public/pond/dragon.webp`).
- A slow device first gets a less sharp pond, then less water, then one fish, then
  no pond.
- Phones get one companion instead of three, smaller creatures and a narrower fall.

## The end of the page

`components/layout/site-footer`. A black sky with the links in it, over an
engraving: King Baldwin IV walks on a white horse with a golden cross, thin gold
strands of light go round him, and the churches of Edward's life stand on the
hills. From the king outwards, each pair further back, smaller and darker:

| | Left | Right |
|---|------|-------|
| Near | Holy Eucharist, New Westminster (his parish) | Notre-Dame Basilica, Montreal |
| Middle | Church of the Holy Sepulchre | Saint Joseph's Oratory, Montreal |
| Far | Savior on Spilled Blood | Saint Peter's Basilica |

| File | What |
|------|------|
| `index.tsx` | The links and the copyright line. Server rendered. |
| `scene.tsx` | The plates on top of each other. Loads them 1200 px ahead, fires the rays once, starts and rests the king. |
| `scene.module.css` | `--u` is one pixel of the drawing. It picks the size so that the picture fits under the header; a low, wide window sees more desert. |
| `layers.module.css` | Where each plate goes. Written by the export script, not by hand. |
| `churches.module.css` | Where the churches stand. Under 600 px only the near two. |
| `walk.ts`, `walk-shaders.ts` | The king and the strands, on one WebGL canvas, 24 pictures a second. |
| `strands.ts` | How far out, how long and how fast each strand is. |

- Cream `#efe7d8` on `#0a0a08`. Gold is on the staff's cross and the strands only.
  No glow, mist or haze.
- The walk is one stride of 24 frames. `king-walk.mp4` holds two grey plates, light
  above, body below, so one H.264 file is transparent in every browser. All frames
  are kept on the graphics card, because a looping video stops for a moment at its
  end in some browsers. Frames a browser skips are looked up afterwards.
- It rests out of view. Reduced motion, no WebGL or a film that fails: the still
  picture stays, and the console says why.
- While the last screen scrolls in, the hills rise a little behind the king, as one
  sheet. The effect is switched off when it has arrived: an idle scroll animation
  makes every other movement on the screen slower.
- It lies over the koi, so nothing swims across the picture.

### Making the plates again

`lib/scripts/footer-scene`. The pictures Edward chose are too large for the repo.

- `export.py`: king, desert and light. Needs `king.png`. `cut.py` takes him out of
  his black, `ground.py` and `rays.py` draw the desert and the light.
- `churches.py`: needs `eucharist.png`, `sepulchre.png`, `montreal.png` and
  `oratory.png` on green, and `left.avif` and `right.avif` from
  `git show 3e27717:public/footer/left.avif`.
- `walk.py`: needs the clip on green and `public/footer/king.avif`, which gives the
  walking king his gold cross. It prints the numbers at the top of `walk.ts`.

```bash
cd lib/scripts/footer-scene
uv venv --python 3.11 && uv pip install numpy numba pillow opencv-python-headless
FOOTER_PICTURES=/path/to/the/pictures \
FOOTER_OUT=../../../public/footer \
FOOTER_CSS=../../../components/layout/site-footer/layers.module.css \
python export.py
FOOTER_PICTURES=/path/to/the/pictures FOOTER_OUT=../../../public/footer python churches.py
FOOTER_CLIP=/path/to/king.mp4 FOOTER_OUT=../../../public/footer python walk.py
```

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

## The dog

`app/api/chat/route.ts` takes the question, `lib/chat` answers it.

- `knowledge.ts` turns `portfolio.ts` and `readme-facts.ts` into notes and picks
  up to six for the question. Add README facts by hand in `readme-facts.ts`.
- `reply.ts` holds the rules. A reply with a number that is not in the notes, or
  that speaks as Edward, or that gives a reason for a ranking he never made, is
  refused. It gets one retry, then an honest "I don't know".
- Model: `gpt-6-luna` in `lib/integrations/chat/providers.ts`. Kimi is a backup
  when its key is set.
- Limits: 20 questions a minute, 500 characters in, 700 out (`limits.ts`).
- A failed call logs `[chat] ... failed: <code>` and the visitor reads that the
  dog is asleep, with an email link.
- `bun run ask:dog` asks the real model 15 questions. Needs `OPENAI_API_KEY`.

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

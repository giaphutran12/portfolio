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

## Smoke and wireframe

`components/effects/field`, all in one worker, started after the first paint.

| File | What |
|------|------|
| `wireframe.ts` | The gold lines as cloth on springs. The pointer, scrolling and anything marked `data-pushes-field` shove them. |
| `smoke.ts` | Fluid simulation in WebGL2, no library. |
| `ribbons.ts` | Draws the lines, lit by the smoke. |
| `plain.ts` | Draws the lines without WebGL. |
| `signal.ts` | Tells the koi whether this device has real graphics, and carries their positions back so the lines part around them. |
| `speed-test.ts` | Times a small drawing job. Over 14 ms means no real graphics card, so no smoke. |

- It halves the smoke detail on a slow device, then switches smoke off.
- It stops when the tab is hidden, and when the lines have settled in a calm part
  of the page. Reduced motion gets one still drawing.
- To see the smoke on a machine without a graphics card, run
  `localStorage.setItem('field-force', 'yes')` and reload. The console says which
  renderer runs.

## Koi, the fall and the dragon

`components/effects/koi`. Koi swim over the page and bend the words they pass.
The water grows into a waterfall halfway down (`components/sections/falls`, one
open screen between "X's algorithm" and "More projects"). There the leading koi
climbs, is thrown back once, leaps the lip and becomes a dragon. The dragon
flies down the page with the reader and ends in ink round "Let's connect".

### The files

| File | What |
|------|------|
| `index.tsx`, `run.ts` | Start and stop, food by click or tap. The code is only downloaded after the gold lines report real graphics (`field/signal.ts`). |
| `life.ts` | Joins the world to the page: words, films, sections, what is wet, how much detail. |
| `world.ts` | The whole story, with no page in it, so tests can run it. A `beat` says what the leader is doing. |
| `swimmer.ts`, `body.ts`, `rhythm.ts`, `trail.ts` | A koi: its mind, a chain of joints with weight, the muscles' clock, what the head did where. |
| `flight.ts`, `ride.ts` | The dragon in the air, and designed paths for the change and the ending. |
| `room.ts` | Where the page is empty, and how to stay there. |
| `river.ts`, `gorge.ts` | How fast the water runs, and the shape of the fall, drawn in shares of its box. |
| `figure.ts`, `anatomy.ts`, `limbs.ts`, `strands.ts` | Everything on a creature that is not its line: growth, legs, mane, whiskers, fins. |
| `sculpt/` | The head, modelled in code at five stages of growth. |
| `easel.ts`, `shaders.ts`, `brush.ts` | Drawing creatures in ink. |
| `water.ts`, `water-shaders.ts` | Drawing the water, the cliffs, foam, drops and mist. |
| `pond.ts`, `pond-shaders.ts` | Puts it all on one canvas: the surface that bends things, loose ink, words, films. |
| `judge.ts` | Watches frame times, asks for less detail, prints numbers. |

No library, no image of a creature, no code from other projects.

### How it moves

- A koi is a chain of 20 joints. A travelling wave of muscle bends it, the water
  resists each joint far more sideways than lengthways, and the way it goes comes
  out of that. Nothing moves a body directly. The numbers in `TUNE` (`body.ts`)
  were found by search: tail sweep about 0.2 of the length, Strouhal number about
  0.23, body wave 1.05 body lengths.
- The current is a force on every joint. A fish holds its place on screen by
  swimming hard enough against it.
- The dragon does not swim. Its head has weight, builds speed in a dive, spends it
  in a climb and swings wide. The body runs through the same track.
- `room.ts` maps where words and pictures stand. After the change the dragon is half
  its size and steers through the empty parts. Behind words its ink drops to a fifth,
  behind pictures it is gone (`Calm` in `pond.ts`). The page's words always win.
- The climb starts when the reader can see the foot of the fall. A reader who scrolls
  on makes the leader leap at once, and the shot travels with the screen.
- The world is the page. Scrolling moves the window, never a body. A body that is
  outrun is put down outside the window and comes in at real speed.
- The same seed gives the same life. Steps are fixed at 60 a second, and frames
  are drawn between two steps, so 60 and 120 Hz both look smooth.

### Ink

- `paperAt` tells every pixel if it lies on a cream or a black section. Cream gets
  black ink, black gets white paint with its own light, never a negative.
- The brush (`brush.ts`) is worked out once at the start: bristles, wet wash,
  paper and scales in one texture.
- The rock face is painted once into a picture. The water is painted live.
- `public/pond/head.bin` is the baked head. After a change in `sculpt/` run
  `bun lib/scripts/sculpt-koi.ts` (about a minute).

### How the words and films bend

Near a body, a block of text gets `data-under-water`, which makes its letters
transparent, and the canvas draws the same letters in the same place, bent. The
real text stays in the page: it can be selected, read aloud, clicked and indexed.
Words always stay on top. A playing film near a body is drawn into the canvas from its own element,
only where the surface moves, at most two at a time.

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

Smoke and wireframe only run at the top. As the reader leaves, the lines fade and
the smoke sinks, slows and turns into mist. Below that neither does any work.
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
  and a still picture of the fall.
- A slow device first gets a less sharp pond, then less water, then one fish, then
  no pond.
- Phones get one companion instead of three, smaller creatures and a narrower fall.

## The end of the page

`components/layout/site-footer`. A black sky with the links in it, over an
engraving: a domed church, a Gothic cathedral, and King Baldwin IV with a golden
cross between them.

| File | What |
|------|------|
| `index.tsx` | The links and the copyright line. Server rendered. |
| `scene.tsx` | Eleven plates on top of each other. Loads them 1200 px ahead, fires the rays once, and steps the four walking plates every 120 ms while they are in view. |
| `scene.module.css` | `--u` is one pixel of the drawing. It picks the size so that the picture fits under the header; a low, wide window sees more desert. |
| `layers.module.css` | Where each plate goes. Written by the export script, not by hand. |

- Two inks, `#0a0a08` and `#efe7d8`. The gold `#c8a97e` is on the cross only.
- Under 600 px it is another composition, with its own plates.
- Reduced motion: one still frame, nothing moves.
- It lies over the koi, so nothing swims across the picture.

### Drawing it again

`lib/scripts/footer-scene`. Python and Blender as a library; no picture comes
from anywhere else. Everything is built from numbers in 3D, then `engrave.py`
cuts the lines.

```bash
cd lib/scripts/footer-scene && mkdir -p ../buf ../out
uv venv --python 3.11 && uv pip install bpy numpy scipy numba pillow scikit-image opencv-python-headless OpenEXR shapely
python orthodox.py && python cathedral.py     # the two churches
python scene.py all                           # light everything, cut every plate
python frames.py king 0 10 && python frames.py knights 0 10
FOOTER_OUT=../../../public/footer \
FOOTER_CSS=../../../components/layout/site-footer/layers.module.css \
python export.py
```

`../buf` and `../out` are working folders of about 1 GB. Do not commit them, nor
the `places.json` that the export leaves beside the pictures.

## Project scenes

`components/sections/projects`: `tower-scene`, `rizzcode-scene`,
`algorithm-scene`. The scroll moments are CSS only (`animation-timeline`), in
`scenes.module.css`. A browser without them, or with reduced motion, shows each
scene finished.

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

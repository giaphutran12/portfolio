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

## Koi

`components/effects/koi`. Koi swim over the page and bend the words they pass.
One of them turns into a dragon between the top of the page and the end, and back
again on the way up.

| File | What |
|------|------|
| `index.tsx`, `run.ts` | Start and stop. The code is only downloaded after the gold lines report real graphics (`field/signal.ts`). |
| `life.ts` | Who swims where, which words are under water, when to use less power. |
| `swimmer.ts`, `spine.ts` | Steering and the body wave. |
| `anatomy.ts`, `head.ts` | The koi and the dragon, one drawing with a `dragon` number from 0 to 1. |
| `words.ts` | Pictures of the words near a fish. |
| `pond.ts`, `shaders.ts`, `mesh.ts` | WebGL2 drawing, no library, no image files. |

How the words bend: near a fish, a block of text gets `data-under-water`, which
makes its letters transparent, and the canvas draws the same letters in the same
place, seen through the water. The real text stays in the page: it can be
selected, read aloud, clicked and indexed. When the water settles the attribute
goes away. No HTML-in-canvas or SVG filter is used, so every browser draws it the
same way.

- `data-floats`: fish pass below this element (films, photos, buttons).
- `data-tone="light"`: a light section, so the fish use darker ink.
- The digits in both font files are the lining ones, because a canvas cannot ask
  for them.
- Reduced motion, forced colours or no real graphics: no koi, nothing downloaded.
- A slow device first gets a less sharp pond, then one fish, then no pond.
- Phones get one companion instead of three.

To see it on a machine without a graphics card use `field-force`, as above.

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

# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

### Changed
- The dragon no longer works through a list of moves: what he does next follows from his speed, his room and his energy, every visit is different, and he has ten new moves, from a corkscrew to shaking himself like a wet dog.
- Food calls the dragon at once, even out of his dance: he whips round and rushes in faster than he cruises, both jaws wide open. Every pearl gets its own hop, and the last of a series is a long feast.
- The koi grows with every bite, up to 1.6 times, and a well-fed koi becomes a bigger dragon.
- When the page moves, a koi that hangs at the border turns against the water by itself.
- Footer: petals fall, land softly and stay as they landed, and a new one comes from above for each. The floor starts empty and fills with what really fell; the painted petals are gone from the drawing. The scene stays 60 seconds.
- Footer: the flag is real cloth now, drawn where the cloth is instead of a still picture that bends. It is tied to the pole by its upper half, so its lower corner there swings free on a cord. It folds over, shows its back, and sinks when the wind drops. The painted one is gone from the drawings.
- When a fast scroll stops, the dragon leaves his dive in one wide bend instead of tight rings over his own body.
- Footer: each scene gives way to the next in its own manner. One goes into the flame and comes out of the dust at the parley; then window light and petals, a cloak, the light of the cross, and a glint that becomes the lamp.
- The dragon only leaves a slow device after seven slow spells in a row, not seven in a whole visit.
- Nothing pushes the dragon back at the edge of the window any more: he swims round by himself.
- The dragon may swim out over the edge of the window. He goes out in a wide curve and is back within about a second; he no longer bounces off the edge.
- The dragon eats like a crocodile: he lunges with his jaws wide open, leaps with the pearl between his teeth, shakes it, throws his head back, tosses it in and snaps shut. Nothing pulls the pearl to him any more.
- Head of Engineering at BLI, ex SWE + growth at TinyFish.
- The dragon in the chat knows Edward’s story: how he started, Costco, hackathons, League, why he made things. Every fact comes from a public post and links to it.
- Food is food. A koi gets small round grains. The dragon gets a burning pearl: he turns his face to it, opens wide, shuts his teeth on it, chews, and a lump runs down his throat.
- Long soft hair grows between the hard tufts on his body. Gusts run through it from head to tail.
- When he turns to the other side he looks straight at the reader, both eyes lit.
- Out of the water there is wind: air is simulated on a small grid over the window, goes around his body and swirls behind it. Whiskers, mane and the hair of the body move in it, also while nobody scrolls.
- The dragon draws uneven eights instead of rings, and rolls over his own body instead of through it.
- All four legs are one size and the two of a pair move together. They grow as he grows, and are full size only when he is.
- He flies fast round "Let's connect" and across it. A click on it opens the contact links right there.
- Footer: black, then blue, then gold. The flag is the engraved one itself, moving as cloth in a hard wind, a spark shows on the silver mask, petals fall, gusts lift dust around the two horsemen, and a candle swells and sinks in the castle window. The same on phones.
- Pictures further on load right after the first screen.

### Fixed
- The lower corner of the flag at the pole hung stiff. It billows like the rest.
- The flag took 110 ms at once to start. It is spread over about 25 pictures now.
- Food he had just bitten stayed in the air when one flicked the page at that moment.
- On a phone the dragon hunted with the turning circle of a desktop, and often never reached the food. His circle follows his size now.
- A leg jumped by up to 26° when its place on the body passed from one piece of the spine to the next.
- On a phone the tail hung over Baldwin's face.
- The tip of the tail folded over when one flicked back hard on a phone.
- On a phone the buttons of a film cut a hole in the dragon.
- The back legs ran to and fro along his body while one scrolled, and snapped round at the end. They keep one place now, and the body grows between the pairs.
- Going back from dragon to koi he folded over himself, up to 176°. Now he flies home in round turns.
- The loops of the coil no longer cut into each other while the koi changes.
- The dragon stopped for almost a second at "Let's connect", and his head jumped.
- A foot could jump when another part of the body came near.
- The lamp flame had a grey box around it.

## [0.7.0.0] - 2026-12-23

### Changed
- A fast scroll takes the dragon straight up or straight down, head first, at the speed of the reader.
- Footer: each drawing warms from night to gold while the view moves closer, then the next one comes. Phones get tall drawings that lie behind the links.
- The chat opens from a dragon's eye in an ink speech bubble.
- The page climbs. It opens on the hero at its bottom, and scrolling on takes the reader up: about, Tower, X, the fall, the other projects, experience, and the last picture at the very top. The koi now swims the way we go, against water that runs down. Reduced motion and visitors without scripts keep the usual way round.
- Headlines are met first and wait under the bar while their rows come down from behind them.
- Reloading, going back, links in the address, the menu, Tab and the keys all land right on the climbing page, and nothing that loads late moves what one reads.
- One animal from top to bottom. The koi of the first screen climbs the fall itself and grows into the dragon: longer whiskers, antler buds, a longer body, legs out of the fins, a mane, red eyes. Nothing is swapped in or faded over, and scrolling back undoes every step.
- One brush for both: flat cream paint, torn dry edges, a few broken black marks. No grey shading and no drawn scales.
- The dragon has real depth. Head and leg are meshes, the body is one tube on one spine, and it coils like a train on a track, so each loop passes in front of or behind the last.
- After the change the dragon stays with the reader to the end of the page. It keeps beside the people of the last picture.
- New waterfall in the same brush: a few long dry strokes and spray at the foot. The koi swims against the water all the way. The other fish are swept down, only the leader climbs.
- Feeding: the dragon plans one approach to its food and never circles. The head never flips.
- Koi and dragon are solid lenses. Letters, thin lines, films and photos bend round them, as finely as under a click, and letters on a body change to the ink that can be read. The body keeps its full strength over words.
- On the way down the page the dragon turns its face to the reader: eye, open jaw, antlers. When it changes sides its head rolls over in a moment and looks up as it does.
- The koi keeps its face until the snout has grown. The antlers begin as two buds, and all four legs start small as the fins shrink.
- The still picture for visitors without motion or graphics is the new dragon.

### Added
- `onKoiProgress` tells a loading screen how far the pond is, 0 to 1.

### Fixed
- The page no longer freezes while the pond opens. Shaders compile in the background and the rest is done in small slices.
- On phones and small windows the dragon could fail to arrive after a jump down the page.
- Still pictures, such as Skyward's, bend too. Before, only playing films did.
- Gaps and letters over the gold section are gold, not cream.
- Footer links are bent like all other words.

### Removed
- The second dragon version and the switch between the two, the rocks and the lightning.

## [0.6.0.0] - 2026-12-23

### Added
- A waterfall halfway down the page. The page holds still there and the scroll tells the legend: the koi climbs against the current, slips back, leaps, lightning strikes its tail, and it turns into the dragon step by step. Scrolling back undoes every step.
- The dragon is one unbroken body on one spine, with four jointed legs, scales and belly plates that stay on the skin, a fin, antlers, mane and long whiskers. Its head follows the pointer a little.
- The dragon flies down the page with the reader, behind words and pictures, and ends in a burst of ink round "Let's connect". Scrolling back up brings it out of the ink again.
- Clicks and taps drop food. The fish race for it, and a bite in the fall gives the climbing koi a kick.
- Films that play bend with the water when something passes over them.
- A still picture of the dragon for visitors without motion or graphics.

### Changed
- New koi, sculpted and painted in ink by code: black on cream, white on black.
- New movement. The koi really swim: muscles, weight and the push of the water. Scrolling no longer drags them.
- Smoke and wireframe only at the top. The smoke sinks into mist and then only water is left.
- The page ends with King Baldwin over a game of chess, by the light of a lamp that flickers. Four more scenes of Baldwin and Saladin take turns with it, each in night blue, black and gold.

## [0.5.0.0] - 2026-12-23

### Added
- X's algorithm is shown as a real timeline. Posts run past, the filters take four out and say why, the rest are ranked, and the finished feed stays.

### Changed
- New pictures at the end of the page: King Baldwin on a white horse, the Church of the Savior on Spilled Blood and Saint Peter's Basilica, on a dark desert.

### Removed
- The old king, his walk, the knights and both old churches, with the scripts that drew them.

### Removed
- The loose words Linear, Slack, Email and Calendar that floated around the Tower film.

## [0.4.0.0] - 2026-12-22

### Added
- The page ends in an engraved desert: a domed church, a Gothic cathedral, and King Baldwin IV riding between them with a golden cross. Drawn by scripts in this repo.
- The horses walk, the cloak and pennants move, and the light shoots out once when the scene comes into view.

### Changed
- The contact links and the copyright line moved from "Let's connect" into the sky of the new footer.

## [0.3.0.0] - 2026-12-22

### Added
- Koi that swim over the page. The water bends the words they pass, a click makes a ripple, and they avoid the pointer.
- One koi becomes a dragon as the page is scrolled to the end, and a koi again on the way back up.

### Changed
- The gold lines part around the fish.
- Lining digits are now the default digits in both font files. The page looks the same.

## [0.2.0.0] - 2026-12-22

### Added
- Smoke that follows the pointer and a wireframe that gets shoved aside, in one worker with no 3D library. Only on devices that pass a speed test.
- One full-width scene each for Tower, RizzCode and X's algorithm, with its own scroll moment.
- Edward's own films, small, with a sound button.
- A knowledge base for the dog, checks on every reply, length caps, and an honest line when it cannot answer.
- New icon: an E made of three pushed lines.

### Changed
- Black, cream and gold sections, much larger type.
- Both Build Launch Iterate jobs sit under one heading, with Blue Pearl Mortgage as the client. TinyFish is in the past.
- The dog runs on gpt-6-luna.

## [0.1.0.0] - 2026-12-22

### Changed
- Rebuilt the home page. All text is server-rendered and comes from one typed file, `lib/content/portfolio.ts`, instead of Sanity.
- Projects lead with Tower, RizzCode and X's recommendation algorithm. The rest is a compact list with a 16:10 clip or picture each.
- The gold lines are drawn behind everything in a worker and fade behind text. The dog has a fixed home at the edge.
- The chat dog answers from the same content file as the page.
- GSAP, Lenis and three.js load only on pages that use `<Wrapper>`.
- Replaced the starter template's share image and icons, and rewrote the error and 404 pages.

### Added
- Demo clips: drop `<slug>.mp4` and `<slug>.avif` into `public/demos`. See `docs/portfolio.md`.

### Removed
- Logo marquees, tag chips, colour tints over screenshots, the scroll label, the project dialog and the "insider scoop" line.

## [0.0.2.0] - 2026-07-23

### Fixed
- Fixed the mobile nav menu so it can always be closed again: the hamburger now stays visible and tappable above the full-screen overlay, and tapping the dark backdrop also closes the menu.
- Fixed the page scrolling behind the open mobile menu — opening the menu now locks scrolling and closing it always releases the lock, including when leaving the page or resizing to desktop.
- Fixed nav links doing nothing on tap: choosing a section now reliably closes the menu and smooth-scrolls to that section.
- Fixed the mobile menu getting stuck open (and invisibly locking scroll) when the window crosses the desktop breakpoint.
- Fixed the AI assistant and project dialogs painting on top of the open navigation menu.

### Added
- Added keyboard and screen-reader support to the mobile menu: Escape closes it, focus moves into the menu on open and returns to the hamburger on close, and Tab stays within the menu while it is open.
- Added a hamburger-to-X animation, a gentle fade-in for the menu overlay, and reduced-motion support for both.
- Added a regression test suite for the mobile nav (18 tests covering open/close, scroll lock, focus management, breakpoint behavior, and scroll fallbacks).

## [0.0.1.0] - 2026-04-17

### Added
- Added an AI portfolio assistant with an animated dog companion, rich chat formatting, persisted conversation history, and quick prompt actions.
- Added sprite-based dog assets and motion logic with regression tests covering 2D following, freeze behavior, and chat panel scroll behavior.
- Added Kimi configuration helpers and provider resolution tests for multi-provider chat failover.

### Changed
- Updated the chat API to try Kimi first, then fall back to OpenAI when configured.
- Improved the chat panel so hidden UI no longer steals clicks and open-state scrolling stays reliable.

### Fixed
- Fixed the assistant dog regression so it follows in 2D again instead of flattening into 1D movement.
- Fixed sprite-sheet math so the dog animation no longer appears to drift vertically between frames.
- Fixed invalid JSON handling and added direct route tests for chat fallbacks.

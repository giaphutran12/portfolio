# Changelog

All notable changes to this project will be documented in this file.

## [0.5.0.0] - 2026-12-22

### Added
- A waterfall halfway down the page. The leading koi climbs it, is thrown back once, leaps the lip and becomes a dragon in one shot.
- The dragon flies down the page with the reader, and ends in a burst of ink round "Let's connect". Scrolling back up brings it out of the ink again.
- Clicks and taps drop food. The fish race for it, and twelve bites bring the change at the top of the page.
- Films that play bend with the water when something passes over them.
- A still picture of the fall for visitors without motion or graphics.

### Changed
- New creatures, sculpted and painted in ink by code: black on cream, white on black.
- New movement. The koi really swim: muscles, weight and the push of the water. Scrolling no longer drags them.
- Smoke and wireframe only at the top. The smoke sinks into mist and then only water is left.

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

# Words of the dragon code

One thing, one name. Look here before you name something in
`components/effects/koi`. A name in the last column is retired: do not bring it back.
`folder-order.test.ts` fails when a retired type is declared again.

## The animal

| Name | Means | Retired |
|------|-------|---------|
| `mainAnimal` | The koi that leads and later is the dragon. One animal, never swapped. | `leader` |
| `AnimalBody`, `animalBody` | Everything you see of an animal: spine, head, legs, fins, hair. | `Figure` |
| `SwimmingBody`, `swimmingBody` | The chain of 20 joints that water pushes on. Only a koi in the water has one. | `Body` |
| `spine`, `SpinePoint` | The 160 places along the body, from the neck to the tip of the tail. | `line`, `Sample`, `SAMPLES` |
| `perspective` | How big a part looks by its distance from the eye. 1 is close. | `near` |
| `faded` | 0 painted, 1 a dry brush. | `dry`, `lost` |
| `thickness` | How much food has thickened him. | `stout` |
| `roll` | Turn around his own length. 0 shows the back. | |
| `Growth` | How far each part is on its way from koi to dragon, 0 to 1. | |
| `WindField` | The air around the dragon that moves his hair. | `Air` |

## What he does

| Name | Means | Retired |
|------|-------|---------|
| `Activity`, `activity` | What the main animal is doing: `swim`, `scene` (in the fall), `fly`, `home` (back to the fall). | `Beat` of the world |
| `TailBeat`, `TailRhythm` | The strokes of the tail in the water. | `Beat`, `Rhythm` |
| `storyProgress` | How much of the fall is behind the reader, 0 to 1. | `at` of the world |
| `FallScene` | The climb, the change, the coil and the pose, all from `storyProgress`. | `Scene` |
| `FallPath`, `fallPath` | The one drawn line the head follows through the fall. | `Rail`, `rail` |
| `DragonRig` | The fall path and the four legs that belong on it. | `Beast` |
| `WayHome` | The flight from the page back onto the fall path. | |

## Flying

| Name | Means | Retired |
|------|-------|---------|
| `FlownTrack`, `flownTrack`, `TrackPoint` | Where the head has been. The body follows through it. | `track`, `Step` |
| `FlightCourse`, `SwimCourse`, `DiveCourse` | Where to steer now and how fast. | `Course`, `Order`, `Plunge` |
| `turnSpeed` | Radians a second. | `spin` |
| `turnToMake` | Radians still to turn, on the chosen side. | `off` of a course |
| `stepFlight` | One moment of flight with weight. Also used to think ahead. | `fly` |
| `SmoothPath` | A smooth line through a few places, walked by distance. | `Ride` |
| `shortestTurnPath` | Turn, straight, turn: the shortest way onto another course. | `roundWay` |
| `RoamingPath` | The lying eight he flies while the page moves. | `Brushwork` |
| `FlyingArea`, `AreaClaims` | The part of the window he flies in, and what asks him to move over. | `Ground`, `Calls` |
| `EmptySpace`, `OccupiedBox` | Where the page has no words, and what stands there. | `Room`, `Taken` |
| `ScrollDive` | Tells when the page runs so fast that he dives along. | `Dive` |
| `crossingHeight` | How far the head is lifted over his own body. | `over` |
| `DragonHead` | The head in the air: its roll ahead of the body, jaw, gaze and meals. The neck aims, the body does not. | `headRoll`, `face` |
| `backSide` | 1 when he flies left with his back up, -1 to the right. | `flank` of a flight |
| `flightBlend`, `flightSizeBlend`, `tailTipBlend`, `diveBlend` | 0 to 1: how far shape, size, tail tip and dive have moved from the fall to free flight. | `airy`, `sized`, `eased`, `stretch` |
| `neckAsidePx` | How far the neck holds the head beside his way: a leap or a strike at food. The body never sees it. | |

## Eating

| Name | Means | Retired |
|------|-------|---------|
| `FoodPiece`, `foodPieces` | One grain or pearl that floats about. | `Crumb` |
| `DrawnFood` | The same as the painter needs it. | `Morsel` |
| `Chewing`, `chewing` | Jaws, leap, shake, toss and swallow after a catch. | `Bite` |
| `courseToFood`, `FoodSituation`, `Approach` | Which way he flies to food, from what he knows. | `FoodPlanner`, `Feeding`, `Table` |
| `nimble` | How much quicker than usual he turns, 1 is usual. | |
| `betweenJaws`, `jawTips` | Where the teeth meet, and where the jaws end. | `maw`, `mouth` |

## The reader and the page

| Name | Means | Retired |
|------|-------|---------|
| `scrollSpeed` | Pixels a second down the page. | `pace` of the world |
| `scrolledPx` | How far the window moved in this tick. | `moved` |
| `secondsSinceScroll` | Rest of the reader. | `still` |
| `readerJumped` | A link or a reload, not a wheel. | `hasLeapt` |
| `bodyWasMovedUnseen` | An animal was put down somewhere else, out of view. | `jumped` |
| `InwardStroke` | One wide stroke to the far side of the window after a dive. | `exit` |
| `lastWords` | The middle of "Let's connect". He dances round it. | `words` of the world |
| `FallStretch` | Where the page holds still for the fall. | `Span` |
| `waterHeightOf` | From a height on the page to one in the water, which stands still during the fall. | `wet` |
| `WindowView` | The part of the page on the screen. | `View` |
| `PictureArea` | The part of the page that the painter's picture shows. | `View` of the painter |
| `WindowLag` | Follows the window softly, never far behind. | `Lag` |
| `WaterEffects` | Splashes, rings and wind streaks the world asks for. | `Stage` |
| `BorderLine`, `Covers` | Thin lines of the page, and what hides words. | `Rule`, `Lids` |

## The dance

| Name | Means | Retired |
|------|-------|---------|
| `Flow` | How he feels in the dance: energy, speed, room ahead, what he did lately, where he came in. It answers questions such as `isTired()`. | the dealt list of moves |
| `Move` | A name, what it costs him, when he may start it (`canCorkscrew`), and its strokes. | |
| `Stroke` | One piece of a move, drawn from ranges: ahead, until the edge, a turn, or a climb, with a speed. | |
| `Phrase` | One move as it is laid out now, from where he is. `PhraseUnderWay` is the one he flies. | |
| `Gesture` | What the body does during a stroke: `shake`, `stare` or `whip`. | |
| `isShow` | A stroke that only counts when the whole head is in sight. | |
| `DanceGround` | Where he dances. Its edges keep his whole head in the window, below the header. | |
| `one` | Half the shorter side of the ground. Every length in a move is measured in it. | |
| `king` | The people beside the free part of the last picture. He crosses them fast and never stops there. | |
| `BodyShake` | The shake of a wet dog, from head to tail. | |

## Still to be renamed, by the lane that owns the file

`Mark` and `Trail` (swimming), `Laid` (falling and flying),
`flow` for the current, `glide` and `peak` in `Diving`,
`Way` in the turn path, `rise` for a smooth step, and the locals still called
`maw`, `crumb`, `rail`, `figure` and `off`. Constants without a unit get one when their
lane touches them: `Px`, `Seconds`, `PerSecond`, `Radians`.

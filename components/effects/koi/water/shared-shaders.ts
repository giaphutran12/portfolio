/** A spot of the canvas in page pixels, y down, where the card wants it. */
export const ON_CANVAS = `
vec4 onCanvas(vec2 spot, vec2 size) {
  vec2 share = spot / size;
  return vec4(share.x * 2.0 - 1.0, 1.0 - share.y * 2.0, 0.0, 1.0);
}`

/** How far a place is outside a box with round corners, below 0 inside it. */
export const ROUND_BOX = `
float outsideOf(vec2 place, vec2 middle, vec2 half_, float corner) {
  vec2 q = abs(place - middle) - half_ + corner;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corner;
}`

export const PAPER = `
uniform vec2 bands[4];
float paperAt(float y) {
  float paper = 0.0;
  for (int i = 0; i < 4; i++) {
    paper = max(paper, clamp(y - bands[i].x + 0.5, 0.0, 1.0) * clamp(bands[i].y - y + 0.5, 0.0, 1.0));
  }
  return paper;
}`

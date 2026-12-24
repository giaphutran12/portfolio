import { BOX, Dust, NUMBERS } from './dust'
import { Brush, NOISE, type Painter } from './gl'
import type { Dice } from './wind'

/** One piece: a hopping grain is a short stroke, dust is a torn soft cloud. */
const VERTEX = `#version 300 es
in vec2 corner;
in vec4 where;
in vec4 what;
uniform float wide;
uniform vec2 box;
out vec2 spot;
out float strength;
out vec2 kind;
void main() {
  vec2 axis = where.zw;
  vec2 along = normalize(axis + vec2(0.00001, 0.0));
  vec2 side = vec2(-along.y, along.x) * what.x;
  vec2 place = where.xy + axis * corner.x + side * corner.y;
  spot = corner;
  strength = what.y;
  kind = what.zw;
  vec2 share = vec2(place.x / wide, (place.y - box.x) / box.y);
  gl_Position = vec4(share.x * 2.0 - 1.0, 1.0 - share.y * 2.0, 0.0, 1.0);
}`

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 spot;
in float strength;
in vec2 kind;
uniform vec3 paper;
uniform float time;
out vec4 color;
${NOISE}

void main() {
  float round_ = max(0.0, 1.0 - dot(spot, spot));
  float much = round_ * strength;
  if (kind.y > 0.5) {
    vec2 p = spot * vec2(1.7, 1.1) + kind.x * 91.0;
    vec2 curl = vec2(noise(p * 1.6 + time * 0.22), noise(p * 1.6 + 9.0 - time * 0.18));
    float torn = noise(p * 1.9 + curl * 2.2) * 0.62 + noise(p * 4.7 + curl * 2.6) * 0.38;
    much *= round_ * smoothstep(0.3, 0.78, torn);
    much *= 0.82 + 0.36 * hash(floor(gl_FragCoord.xy * 0.75));
  }
  color = vec4(paper * much, much);
}`

/** Dust between the two armies, as the wind lifts it. */
export function dustPainter(
  canvas: HTMLCanvasElement,
  dice: Dice
): Painter | null {
  const brush = Brush.on(canvas, {
    name: 'dust',
    vertex: VERTEX,
    fragment: FRAGMENT,
  })
  if (!brush) return null
  const { gl } = brush
  brush.feedSquare()
  const feedPieces = brush.feed({ where: 4, what: 4 }, true)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)

  let dust: Dust | null = null
  const dustFor = (wide: number) =>
    dust && Math.abs(wide - dust.wide) <= 0.02 ? dust : new Dust(wide, dice)
  let time = 0
  return {
    draw: (seconds, { paper }) => {
      time += seconds
      dust = dustFor((canvas.width / canvas.height) * BOX.height)
      dust.move(seconds)
      feedPieces(dust.pieces, dust.count * NUMBERS)
      brush.clear()
      brush.set({
        wide: [dust.wide],
        time: [time],
        box: [BOX.top, BOX.height],
        paper,
      })
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, dust.count)
      return true
    },
    end: () => brush.end(),
  }
}

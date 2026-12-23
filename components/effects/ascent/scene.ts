import { carp, fins } from './carp'
import { batch } from './gpu'
import { head } from './head'
import { Ink } from './ink'
import { articulate } from './limbs'
import { Motion } from './motion'
import { armour, scales, sweep } from './scales'
import { ease, growth, liftOff, spine } from './spine'
import { drawLeg, engraving } from './talons'
import { engrave } from './visage'
import { falls, riverInk, storm } from './water'
export function scene(gl: WebGL2RenderingContext, small: boolean) {
  const ink = new Ink()
  const bed = scales(ink)
  const water = riverInk(ink)
  const fish = carp(ink)
  const mask = engrave(ink)
  const anatomy = engraving(ink)
  const { shell, bands, spike } = armour(ink)
  const { mesh, draw, drop } = batch(gl, ink.page, bed, shell, bands)
  function frame(p: number, time: number, motion = new Motion()) {
    const g = growth(p)
    const aspect = gl.drawingBufferWidth / gl.drawingBufferHeight
    const tall = aspect < 0.93
    const width = tall ? 560 : 1000
    const height = tall ? 970 : 565
    const h = Math.max(height, (width + (tall ? 40 : 0)) / aspect)
    const margin = (h - height) / 2
    const rings = spine(
      p,
      g,
      time * 1.65,
      tall,
      18 * motion.look.value,
      motion.tail.value
    )
    mesh.reset()
    falls(mesh, water, p, time, width, height, margin, small)
    fins(mesh, fish, rings, g, motion.fins.value, motion.tail.value, false)
    const legs = articulate(rings, g, motion, tall)
    const forward = ease(0, 0.004, g.flight)
    if (forward < 1) drawLeg(mesh, anatomy, legs[1]!)
    sweep(mesh, rings, g, small, spike, motion.fins.value, legs)
    if (forward > 0) drawLeg(mesh, anatomy, legs[1]!, forward)
    for (const i of [3, 2, 0]) drawLeg(mesh, anatomy, legs[i]!)
    fins(mesh, fish, rings, g, motion.fins.value, motion.tail.value, true)
    head(mesh, mask, fish, rings, g, motion, p, tall)
    storm(mesh, water, p, g, rings, time, width, height, margin, small)
    const bank = ease(0.765, 0.82, p) * (1 - ease(0.862, 0.927, p))
    const view = h * (1 + bank * (tall ? 0.024 : 0.123))
    draw(
      width / 2 - bank * (tall ? 20 : 152),
      height / 2 - 9 * motion.tilt.value + margin * g.flight,
      view * aspect,
      view,
      g.length,
      liftOff(g.flight)
    )
  }
  return { frame, drop }
}

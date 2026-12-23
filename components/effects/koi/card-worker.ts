/**
 * Asks the graphics card a tiny question again and again, away from the page,
 * until it answers at once a few times in a row. Only then does the page open
 * its own context, so it never stands in the queue of somebody else's work.
 */
const QUICK_MS = 6
const IN_A_ROW = 4
const PAUSE_MS = 12

const gl = new OffscreenCanvas(1, 1).getContext('webgl2')
const answer = new Uint8Array(4)
let quick = 0

function ask() {
  if (!gl || gl.isContextLost() || quick >= IN_A_ROW) {
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    self.postMessage(null)
    return
  }
  const asked = performance.now()
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, answer)
  quick = performance.now() - asked < QUICK_MS ? quick + 1 : 0
  setTimeout(ask, PAUSE_MS)
}

ask()

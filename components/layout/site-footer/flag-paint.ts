import { Cloth } from './cloth'
import { CORNERS, FlagNet, flatPlaces } from './flag-net'
import { FRAGMENT, VERTEX } from './flag-shader'
import { Brush, type Painter, type Tones } from './gl'

/** Where the cloth hangs on its canvas, in shares of the height of that. */
export interface Hang {
  x: number
  y: number
  height: number
}

function netFeeder(brush: Brush) {
  const { gl } = brush
  const feedPoints = brush.feed({ point: 3 })
  const feedNormals = brush.feed({ normal: 3 })
  brush.feed({ place: 3 })(flatPlaces())
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, CORNERS, gl.STATIC_DRAW)
  return ({ points, normals }: FlagNet) => {
    feedPoints(points)
    feedNormals(normals)
  }
}

/** The flag of Jerusalem in the wind. `hang` is asked again for every picture. */
export function flagPainter(
  canvas: HTMLCanvasElement,
  hang: () => Hang
): Painter | null {
  const brush = Brush.on(canvas, 'flag', VERTEX, FRAGMENT)
  if (!brush) return null
  const { gl } = brush
  const cloth = new Cloth()
  const net = new FlagNet()
  const feed = netFeeder(brush)
  gl.enable(gl.DEPTH_TEST)

  const paint = (tones: Tones) => {
    feed(net)
    const { x, y, height } = hang()
    const tall = canvas.height
    brush.clear()
    brush.set({
      hang: [x * tall, y * tall, height * tall],
      size: [canvas.width, tall],
      ink: tones.ink,
      paper: tones.paper,
    })
    gl.drawElements(gl.TRIANGLES, CORNERS.length, gl.UNSIGNED_SHORT, 0)
  }

  return {
    draw: (seconds, tones) => {
      if (cloth.isSettling()) {
        cloth.settle()
        return false
      }
      cloth.move(seconds)
      net.follow(cloth)
      paint(tones)
      return true
    },
    end: () => brush.end(),
  }
}

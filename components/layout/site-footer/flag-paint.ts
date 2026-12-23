import { ACROSS, Cloth, DOWN } from './cloth'
import { type Color, type Painter, programOf } from './gl'

/** Where the cloth hangs on its canvas, in shares of the height of that. */
export interface Hang {
  x: number
  y: number
  height: number
}

/** The drawn flag, cut out of the picture, in each of its three lights. */
const DRAWN = ['black', 'night', 'gold'] as const
/** No light at all, until the drawings are there. */
const UNSEEN: Color = [0, 0, 0]
const fileOf = (shade: string) => `/footer/flag-${shade}.webp`

/**
 * The drawn flag moves as cloth does: every point of the drawing goes as far
 * from its place as the cloth is from where it usually hangs. The numbers are
 * pixels of the wide picture, the pole on the right.
 */
export const VERTEX = `#version 300 es
in vec3 away;
in vec3 normal;
in vec3 facing;
in vec2 place;
uniform vec3 hang;
uniform vec2 size;
out vec2 drawn;
out float light;
const vec2 POLE = vec2(226.0, 170.0);
const float TALL = 256.0;
const vec4 CUT = vec4(8.0, 150.0, 232.0, 360.0);
const vec3 SUN = vec3(0.62, -0.42, 0.66);
void main() {
  vec2 high = mix(vec2(227.0, 154.0), vec2(12.0, 252.0), place.x);
  vec2 low = mix(vec2(237.0, 434.0), vec2(12.0, 508.0), place.x);
  vec2 spot = mix(high, low, place.y);
  drawn = (spot - CUT.xy) / CUT.zw;
  float loose = place.y * (1.0 - place.x);
  vec2 moved = vec2(away.x * 0.6 + away.z * 0.28, away.y * 0.8 + away.z * mix(0.16, 1.00, loose));
  vec2 pixel = hang.xy + ((spot - POLE) / TALL + moved) * hang.z;
  vec2 clip = pixel / size * 2.0 - 1.0;
  gl_Position = vec4(clip.x, -clip.y, 0.0, 1.0);
  vec3 sun = normalize(SUN);
  light = dot(normal, sun) - dot(facing, sun);
}`

/** In a fold the drawn lines grow darker first, as in an engraving. */
export const FRAGMENT = `#version 300 es
precision highp float;
in vec2 drawn;
in float light;
uniform sampler2D black;
uniform sampler2D night;
uniform sampler2D gold;
uniform vec3 shades;
out vec4 color;
void main() {
  vec4 flag = texture(black, drawn) * shades.x + texture(night, drawn) * shades.y + texture(gold, drawn) * shades.z;
  vec3 tone = flag.rgb / max(flag.a, 0.004);
  float fold = clamp(-light, 0.0, 1.0);
  tone = pow(tone, vec3(1.0 + 1.5 * fold)) * (1.0 - 0.25 * fold);
  tone *= 1.0 + 0.22 * clamp(light, 0.0, 1.0);
  color = vec4(min(tone, 1.0) * flag.a, flag.a);
}`

/** The three drawings, and whether all of them are there yet. */
function drawings(gl: WebGL2RenderingContext) {
  let waiting: number = DRAWN.length
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
  for (const [slot, shade] of DRAWN.entries()) {
    const picture = new Image()
    picture.src = fileOf(shade)
    picture
      .decode()
      .then(() => {
        gl.activeTexture(gl.TEXTURE0 + slot)
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          picture
        )
        gl.generateMipmap(gl.TEXTURE_2D)
        gl.texParameteri(
          gl.TEXTURE_2D,
          gl.TEXTURE_MIN_FILTER,
          gl.LINEAR_MIPMAP_LINEAR
        )
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        waiting -= 1
      })
      .catch(() => {
        console.warn(
          `footer: ${picture.src} did not load, the flag stays still`
        )
      })
  }
  return () => waiting === 0
}

/** Every grid square as two triangles. */
export function corners(): Uint16Array {
  const all: number[] = []
  for (let down = 0; down < DOWN - 1; down++) {
    for (let across = 0; across < ACROSS - 1; across++) {
      const i = down * ACROSS + across
      all.push(i, i + 1, i + ACROSS, i + 1, i + ACROSS + 1, i + ACROSS)
    }
  }
  return new Uint16Array(all)
}

export function places(): Float32Array {
  const all: number[] = []
  for (let down = 0; down < DOWN; down++) {
    for (let across = 0; across < ACROSS; across++) {
      all.push(across / (ACROSS - 1), down / (DOWN - 1))
    }
  }
  return new Float32Array(all)
}

/** The flag of Jerusalem in the wind. `hang` is asked again for every picture. */
export function flagPainter(
  canvas: HTMLCanvasElement,
  hang: () => Hang
): Painter | null {
  const gl = canvas.getContext('webgl2', { antialias: true })
  if (!gl) return null
  const program = programOf(gl, {
    name: 'flag',
    vertex: VERTEX,
    fragment: FRAGMENT,
  })
  if (!program) return null

  const cloth = new Cloth()
  const feed = (name: string, size: number, data: Float32Array) => {
    const buffer = gl.createBuffer()
    const where = gl.getAttribLocation(program, name)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(where)
    gl.vertexAttribPointer(where, size, gl.FLOAT, false, 0, 0)
    return () => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data)
    }
  }
  const away = new Float32Array(cloth.points.length)
  const renewAway = feed('away', 3, away)
  const renewNormals = feed('normal', 3, cloth.normals)
  const renewFacing = feed('facing', 3, cloth.facing)
  feed('place', 2, places())
  const order = corners()
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  const isDrawn = drawings(gl)
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const lights = DRAWN.map(uniform)
  const [hangAt, sizeAt, shadesAt] = [
    uniform('hang'),
    uniform('size'),
    uniform('shades'),
  ]

  const paint = (shades: Color) => {
    const { x, y, height } = hang()
    const tall = canvas.height
    for (let i = 0; i < away.length; i++) {
      away[i] = (cloth.points[i] as number) - (cloth.usual[i] as number)
    }
    renewAway()
    renewNormals()
    renewFacing()
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.useProgram(program)
    for (const [slot, light] of lights.entries()) gl.uniform1i(light, slot)
    gl.uniform3f(hangAt, x * tall, y * tall, height * tall)
    gl.uniform2f(sizeAt, canvas.width, canvas.height)
    gl.uniform3f(shadesAt, ...shades)
    gl.drawElements(gl.TRIANGLES, order.length, gl.UNSIGNED_SHORT, 0)
  }

  return {
    draw: (seconds, { shades }) => {
      const isReady = cloth.isSettled() && isDrawn()
      if (isReady) cloth.move(seconds)
      paint(isReady ? shades : UNSEEN)
      return isReady
    },
    end: () => gl.getExtension('WEBGL_lose_context')?.loseContext(),
  }
}

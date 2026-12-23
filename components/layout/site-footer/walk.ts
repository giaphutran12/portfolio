import { STRAND_COUNT, STRAND_POINTS, strandLooks } from './strands'
import {
  FRAME_FRAGMENT,
  FRAME_VERTEX,
  KING_FRAGMENT,
  KING_VERTEX,
  STRAND_FRAGMENT,
  STRAND_VERTEX,
} from './walk-shaders'

/** The box of the canvas in the drawing of the king at full size. */
const VIEW = { left: -800, top: -1530, width: 1600, height: 1560 }
/** One frame of the walk in that drawing. Printed by footer-scene/walk.py. */
const FRAME = { left: -668.6, top: -1421.8, width: 1337.3, height: 1443.6 }
const FRAMES = 24
const FRAMES_A_SECOND = 24
/** The frame that looks most like the still picture. */
const FIRST_FRAME = 6
/** Pixels in the film for every pixel of the drawing. */
const SHARPEST = 0.95
/** Frames are kept a little larger than they are shown, so they stay crisp. */
const SPARE = 1.4
const SMALL_SCREEN = 600
/** How far from his middle the churches begin. No strand crosses one. */
const GAP = 660
const SMALL_GAP = 270
/** After two rounds of the film, the frames that were missed are looked up. */
const ROUNDS_MS = 2400
const SEEK_MS = 1500

/** Down to where the cross reaches in every frame, as a share of its height. */
const CROSS_ENDS = [
  0.1133, 0.1125, 0.1121, 0.112, 0.1124, 0.1132, 0.1142, 0.1152, 0.1157, 0.1157,
  0.1154, 0.1149, 0.1142, 0.1136, 0.1131, 0.1129, 0.1129, 0.1133, 0.114, 0.1148,
  0.1153, 0.1153, 0.1149, 0.1142,
] as const

export interface Walk {
  play: () => void
  rest: () => void
  close: () => void
}

interface Program {
  program: WebGLProgram
  enter: () => void
  at: (name: string) => WebGLUniformLocation | null
}

function compile(
  gl: WebGL2RenderingContext,
  vertex: string,
  fragment: string
): Program {
  const program = gl.createProgram()
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(kind)
    if (!shader) throw new Error('no shader')
    gl.shaderSource(shader, `#version 300 es\nprecision highp float;${source}`)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`shader: ${gl.getProgramInfoLog(program)}`)
  }
  return {
    program,
    enter: () => gl.useProgram(program),
    at: (name) => gl.getUniformLocation(program, name),
  }
}

function soften(gl: WebGL2RenderingContext, target: number, small: number) {
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, small)
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
}

/** Shows one moment of the film. False when the browser will not go there. */
function goTo(video: HTMLVideoElement, seconds: number): Promise<boolean> {
  return new Promise((resolve) => {
    const answer = (didArrive: boolean) => {
      window.clearTimeout(timer)
      video.removeEventListener('seeked', arrive)
      resolve(didArrive)
    }
    // The picture of the new moment is there one frame after the event.
    const arrive = () =>
      requestAnimationFrame(() => requestAnimationFrame(() => answer(true)))
    const timer = window.setTimeout(answer, SEEK_MS, false)
    video.addEventListener('seeked', arrive)
    video.currentTime = seconds
  })
}

/** Plays the film and reports the time of every frame that is on screen. */
function watch(
  video: HTMLVideoElement,
  onFrame: (seconds: number) => boolean
): Promise<void> {
  return new Promise((resolve) => {
    const timer = window.setTimeout(resolve, ROUNDS_MS)
    const look = (seconds: number) => {
      if (onFrame(seconds)) {
        window.clearTimeout(timer)
        resolve()
      } else wait()
    }
    const wait = () => {
      if ('requestVideoFrameCallback' in video) {
        video.requestVideoFrameCallback((_, { mediaTime }) => look(mediaTime))
      }
    }
    wait()
    video.play().catch((error: unknown) => {
      const reason = error instanceof Error ? error.name : 'unknown'
      console.info(`[footer] the film may not play: ${reason}`)
      window.clearTimeout(timer)
      resolve()
    })
  })
}

/**
 * Keeps every frame of the film on the graphics card. A looping video stops for
 * a moment at its end in some browsers, kept frames never do.
 */
async function keepFrames(
  gl: WebGL2RenderingContext,
  video: HTMLVideoElement,
  sharpness: number
): Promise<WebGLTexture> {
  const width = Math.min(
    video.videoWidth,
    Math.ceil(FRAME.width * Math.min(sharpness * SPARE, SHARPEST))
  )
  const height = Math.round((width * FRAME.height) / FRAME.width)
  const frames = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, frames)
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RG8, width, height, FRAMES)
  soften(gl, gl.TEXTURE_2D_ARRAY, gl.LINEAR)

  const picture = gl.createTexture()
  const desk = gl.createFramebuffer()
  const copier = compile(gl, FRAME_VERTEX, FRAME_FRAGMENT)
  const kept = new Set<number>()

  const keep = (frame: number) => {
    if (kept.has(frame)) return
    gl.bindTexture(gl.TEXTURE_2D, picture)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video)
    gl.generateMipmap(gl.TEXTURE_2D)
    soften(gl, gl.TEXTURE_2D, gl.LINEAR_MIPMAP_LINEAR)
    gl.bindFramebuffer(gl.FRAMEBUFFER, desk)
    gl.framebufferTextureLayer(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      frames,
      0,
      frame
    )
    gl.viewport(0, 0, width, height)
    gl.disable(gl.BLEND)
    copier.enter()
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    kept.add(frame)
  }

  try {
    let isOver = false
    await watch(video, (seconds) => {
      if (isOver) return true
      keep(Math.floor(seconds * FRAMES_A_SECOND + 0.25) % FRAMES)
      return kept.size === FRAMES
    })
    isOver = true
    const played = kept.size
    video.pause()
    for (let frame = 0; frame < FRAMES; frame++) {
      if (kept.has(frame)) continue
      if (!(await goTo(video, (frame + 0.5) / FRAMES_A_SECOND))) {
        throw new Error(`frame ${frame} never came, ${kept.size} did`)
      }
      keep(frame)
    }
    console.info(`[footer] ${played} steps kept in play, the rest looked up`)
    return frames
  } catch (error) {
    gl.deleteTexture(frames)
    throw error
  } finally {
    gl.deleteTexture(picture)
    gl.deleteFramebuffer(desk)
    gl.deleteProgram(copier.program)
    video.remove()
    URL.revokeObjectURL(video.src)
    video.removeAttribute('src')
    video.load()
  }
}

/** Fetches the whole film first, so every moment of it can be looked up. */
async function loadFilm(
  source: string,
  stage: Element | null
): Promise<HTMLVideoElement> {
  const answer = await fetch(source)
  if (!answer.ok) throw new Error(`the film answered ${answer.status}`)
  const address = URL.createObjectURL(await answer.blob())
  const video = document.createElement('video')
  video.muted = true
  video.loop = true
  video.playsInline = true
  video.preload = 'auto'
  // Safari only plays a film that is in the page.
  video.style.cssText =
    'position:absolute;width:2px;height:2px;opacity:0;pointer-events:none'
  stage?.append(video)
  try {
    await new Promise<void>((resolve, reject) => {
      video.addEventListener('loadeddata', () => resolve(), { once: true })
      video.addEventListener(
        'error',
        () => reject(new Error(`film error ${video.error?.code ?? 0}`)),
        { once: true }
      )
      video.src = address
      // Phones that save power only load a film when it is asked to play.
      video.play().catch(() => undefined)
    })
  } catch (error) {
    video.remove()
    throw error
  }
  return video
}

/**
 * The king walks in place, and fine strands of light go round behind him. One
 * canvas draws both. It rests while nobody can see it.
 */
export async function openWalk(
  canvas: HTMLCanvasElement,
  onLost: () => void
): Promise<Walk> {
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    stencil: false,
  })
  if (!gl) throw new Error('no graphics here')
  const closing = new AbortController()
  const { signal } = closing

  const sharpnessNow = () =>
    Math.min(
      (canvas.clientWidth * window.devicePixelRatio) / VIEW.width,
      SHARPEST
    )
  const isSmall = window.innerWidth < SMALL_SCREEN
  const size = isSmall ? '-small' : ''
  const video = await loadFilm(
    `/footer/king-walk${size}.mp4`,
    canvas.parentElement
  )
  const frames = await keepFrames(gl, video, sharpnessNow())

  const king = compile(gl, KING_VERTEX, KING_FRAGMENT)
  const strand = compile(gl, STRAND_VERTEX, STRAND_FRAGMENT)
  const looks = strandLooks()
  const blank = gl.createVertexArray()
  strand.enter()
  gl.uniform4fv(strand.at('looks'), looks)
  gl.uniform4f(strand.at('view'), VIEW.left, VIEW.top, VIEW.width, VIEW.height)
  gl.uniform1f(strand.at('gap'), isSmall ? SMALL_GAP : GAP)
  king.enter()
  gl.uniform4f(king.at('view'), VIEW.left, VIEW.top, VIEW.width, VIEW.height)
  gl.uniform4f(king.at('box'), FRAME.left, FRAME.top, FRAME.width, FRAME.height)
  const uniforms = {
    clock: strand.at('clock'),
    light: strand.at('light'),
    pixel: strand.at('pixel'),
    frame: king.at('frame'),
    cross: king.at('cross'),
  }

  let request = 0
  let last = 0
  let clock = 0
  let drawn = -1

  const draw = () => {
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.bindVertexArray(blank)
    strand.enter()
    gl.uniform1f(uniforms.clock, clock)
    gl.uniform1f(uniforms.light, Math.min(1, clock / 1.6))
    gl.uniform1f(uniforms.pixel, VIEW.width / canvas.width)
    gl.drawArraysInstanced(
      gl.TRIANGLE_STRIP,
      0,
      STRAND_POINTS * 2,
      STRAND_COUNT
    )
    const frame = (FIRST_FRAME + Math.floor(clock * FRAMES_A_SECOND)) % FRAMES
    king.enter()
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, frames)
    gl.uniform1f(uniforms.frame, frame)
    gl.uniform1f(uniforms.cross, CROSS_ENDS[frame] ?? 0)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  const step = (now: number) => {
    request = requestAnimationFrame(step)
    clock += Math.min(0.1, (now - last) / 1000)
    last = now
    // Nothing moves between two steps of the walk, so the page rests there.
    const beat = Math.floor(clock * FRAMES_A_SECOND)
    if (beat === drawn) return
    drawn = beat
    draw()
  }

  const fit = () => {
    const sharpness = sharpnessNow()
    if (!sharpness) return
    canvas.width = Math.round(VIEW.width * sharpness)
    canvas.height = Math.round(VIEW.height * sharpness)
    draw()
  }
  const observer = new ResizeObserver(fit)
  observer.observe(canvas)
  fit()

  const rest = () => {
    cancelAnimationFrame(request)
    request = 0
  }
  const play = () => {
    if (request || signal.aborted) return
    last = performance.now()
    request = requestAnimationFrame(step)
  }
  const close = () => {
    if (signal.aborted) return
    closing.abort()
    rest()
    observer.disconnect()
    gl.deleteTexture(frames)
    gl.deleteProgram(king.program)
    gl.deleteProgram(strand.program)
    gl.deleteVertexArray(blank)
  }
  canvas.addEventListener(
    'webglcontextlost',
    () => {
      console.warn('[footer] graphics lost, the king stands still')
      close()
      onLost()
    },
    { signal }
  )
  console.info(`[footer] the king walks, ${canvas.width}x${canvas.height}`)
  return { play, rest, close }
}

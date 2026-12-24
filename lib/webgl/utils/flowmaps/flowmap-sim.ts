import {
  HalfFloatType,
  NoBlending,
  ShaderMaterial,
  type Texture,
  Vector2,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import Program from '../program'

const NUMBERS = { type: HalfFloatType, depthBuffer: false }
const POINTER_GAIN = 100
const POINTER_EASE = 0.07

const pointerEvents = () =>
  'ontouchstart' in window
    ? (['touchstart', 'touchmove'] as const)
    : (['mousemove'] as const)

const pagePointOf = (event: MouseEvent | TouchEvent) =>
  'changedTouches' in event ? event.changedTouches[0] : event

export class Flowmap {
  renderer: WebGLRenderer
  uniform = { value: null as Texture | null }
  mask = {
    read: null as WebGLRenderTarget | null,
    write: null as WebGLRenderTarget | null,

    swap: () => {
      const temp = this.mask.read
      this.mask.read = this.mask.write
      this.mask.write = temp
      this.uniform.value = this.mask.read?.texture ?? null
    },
  }
  aspect = 1
  lastMouse = new Vector2()
  mouse = new Vector2()
  targetMouse = new Vector2()
  velocity = new Vector2()
  program: Program
  material: ShaderMaterial

  constructor(
    renderer: WebGLRenderer,
    { size = 128, falloff = 0.3, alpha = 1, dissipation = 0.98 } = {}
  ) {
    this.renderer = renderer

    this.mask.read = new WebGLRenderTarget(size, size, NUMBERS)
    this.mask.write = new WebGLRenderTarget(size, size, NUMBERS)
    this.mask.swap()

    this.material = new ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        tMap: this.uniform,

        uFalloff: { value: falloff * 0.5 },
        uAlpha: { value: alpha },
        uDissipation: { value: dissipation },

        uAspect: { value: 1 },
        uMouse: { value: this.mouse },
        uVelocity: { value: this.velocity },
      },
      blending: NoBlending,
      depthTest: false,
      depthWrite: false,
    })

    this.program = new Program(this.material)

    for (const name of pointerEvents()) {
      window.addEventListener(name, this.updateMouse, false)
    }
  }

  updateMouse = (event: MouseEvent | TouchEvent) => {
    const point = pagePointOf(event)
    if (!point) return

    const { width, height } = this.renderer.getSize(new Vector2())
    this.aspect = width / height
    this.material.uniforms.uAspect!.value = this.aspect
    this.targetMouse.set(point.pageX / width, 1 - point.pageY / height)
  }

  update() {
    this.followPointer()
    this.stamp()
  }

  private followPointer() {
    const wasStill = this.velocity.length() === 0

    this.velocity
      .copy(this.targetMouse)
      .sub(this.mouse)
      .multiplyScalar(POINTER_GAIN)
    this.mouse.lerp(this.targetMouse, wasStill ? 1 : POINTER_EASE)

    if (this.velocity.length() < 1) this.forgetPointer()
  }

  private forgetPointer() {
    this.targetMouse.set(-1, -1)
    this.mouse.set(-1, -1)
    this.velocity.set(0, 0)
  }

  private stamp() {
    const { renderer, mask } = this
    const { autoClear } = renderer
    renderer.autoClear = false
    if (mask.write) renderer.setRenderTarget(mask.write)
    this.program.render(renderer)
    mask.swap()

    renderer.autoClear = autoClear
    renderer.setRenderTarget(null)
  }

  set falloff(value) {
    this.material.uniforms.uFalloff!.value = value
  }

  get falloff() {
    return this.material.uniforms.uFalloff!.value
  }

  set dissipation(value) {
    this.material.uniforms.uDissipation!.value = value
  }

  get dissipation() {
    return this.material.uniforms.uDissipation!.value
  }

  destroy(): null {
    for (const name of pointerEvents()) {
      window.removeEventListener(name, this.updateMouse, false)
    }

    this.mask.read?.dispose()
    this.mask.write?.dispose()
    this.material.dispose()
    this.program.mesh.geometry.dispose()
    this.program.scene.clear()

    return null
  }
}

const vertexShader = `

    varying vec2 vUv;

    void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
    }
`

const fragmentShader = `
    precision highp float;

    uniform sampler2D tMap;

    uniform float uFalloff;
    uniform float uAlpha;
    uniform float uDissipation;
    
    uniform float uAspect;
    uniform vec2 uMouse;
    uniform vec2 uVelocity;

    varying vec2 vUv;

    void main() {
        vec4 color = texture2D(tMap, vUv) * uDissipation;

        vec2 cursor = vUv - uMouse;
        cursor.x *= uAspect;

        vec3 stamp = vec3(uVelocity * vec2(1, -1), 1.0 - pow(1.0 - min(1.0, length(uVelocity)), 3.0));
        float falloff = smoothstep(uFalloff, 0.0, length(cursor)) * uAlpha;

        color.rgb = mix(color.rgb, stamp, vec3(falloff));

        gl_FragColor = vec4(color.rgb, 1.0);
    }
`

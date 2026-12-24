import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  GLSL3,
  HalfFloatType,
  Mesh,
  NearestFilter,
  NoBlending,
  OrthographicCamera,
  RawShaderMaterial,
  RedFormat,
  type RenderTargetOptions,
  RGFormat,
  type Texture,
  Vector2,
  type WebGLRenderer,
  WebGLRenderTarget,
} from 'three'

interface DoubleRenderTarget {
  read: WebGLRenderTarget
  write: WebGLRenderTarget
  swap: () => void
  setSize: (width: number, height: number) => void
  dispose: () => void
}

interface Splat {
  x: number
  y: number
  dx: number
  dy: number
}

interface FluidOptions {
  size?: number
  dyeRes?: number
  iterations?: number
  densityDissipation?: number
  velocityDissipation?: number
  pressureDissipation?: number
  curlStrength?: number
  radius?: number
}

function getDoubleRenderTarget(
  width: number,
  height: number,
  options?: RenderTargetOptions
): DoubleRenderTarget {
  const renderTarget: DoubleRenderTarget = {
    read: new WebGLRenderTarget(width, height, options),
    write: new WebGLRenderTarget(width, height, options),
    swap: () => {
      const temp = renderTarget.read
      renderTarget.read = renderTarget.write
      renderTarget.write = temp
    },
    setSize: (width: number, height: number) => {
      renderTarget.read.setSize(width, height)
      renderTarget.write.setSize(width, height)
    },
    dispose: () => {
      renderTarget.read.dispose()
      renderTarget.write.dispose()
    },
  }

  return renderTarget
}

const NUMBERS: RenderTargetOptions = { type: HalfFloatType, depthBuffer: false }
const SINGLE_NUMBERS: RenderTargetOptions = {
  ...NUMBERS,
  format: RedFormat,
  magFilter: NearestFilter,
  minFilter: NearestFilter,
}

function getFullscreenTriangle(): BufferGeometry {
  const geometry = new BufferGeometry()
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3)
  )
  geometry.setAttribute('uv', new Float32BufferAttribute([0, 2, 0, 0, 2, 0], 2))

  return geometry
}

const baseVertexShader = `
precision highp float;

in vec3 position;
in vec2 uv;

uniform vec2 texelSize;

out vec2 vUv;
out vec2 vL;
out vec2 vR;
out vec2 vT;
out vec2 vB;

void main () {
  vUv = uv;
  vL = vUv - vec2(texelSize.x, 0.0);
  vR = vUv + vec2(texelSize.x, 0.0);
  vT = vUv + vec2(0.0, texelSize.y);
  vB = vUv - vec2(0.0, texelSize.y);

  gl_Position = vec4(position, 1.0);
}
`

const clearShader = `
precision mediump float;
precision mediump sampler2D;

uniform sampler2D uTexture;
uniform float value;

in highp vec2 vUv;

out vec4 FragColor;

void main () {
  FragColor = value * texture(uTexture, vUv);
}
`

const splatShader = `
precision highp float;
precision highp sampler2D;

uniform sampler2D uTarget;
uniform float uAspect;
uniform vec3 color;
uniform vec2 point;
uniform float radius;

in vec2 vUv;

out vec4 FragColor;

void main () {
  vec2 p = vUv - point.xy;
  p.x *= uAspect;
  vec3 splat = exp(-dot(p, p) / radius) * color;
  vec3 base = texture(uTarget, vUv).xyz;

  FragColor = vec4(base + splat, 1.0);
}
`

const advectionShader = `
precision highp float;
precision highp sampler2D;

uniform sampler2D uVelocity;
uniform sampler2D uSource;
uniform vec2 texelSize;
uniform float dt;
uniform float dissipation;

in vec2 vUv;

out vec4 FragColor;

void main () {
  vec2 coord = vUv - dt * texture(uVelocity, vUv).xy * texelSize;

  FragColor = dissipation * texture(uSource, coord);
  FragColor.a = 1.0;
}
`

const divergenceShader = `
precision mediump float;
precision mediump sampler2D;

uniform sampler2D uVelocity;

in highp vec2 vUv;
in highp vec2 vL;
in highp vec2 vR;
in highp vec2 vT;
in highp vec2 vB;

out vec4 FragColor;

void main () {
  float L = texture(uVelocity, vL).x;
  float R = texture(uVelocity, vR).x;
  float T = texture(uVelocity, vT).y;
  float B = texture(uVelocity, vB).y;
  vec2 C = texture(uVelocity, vUv).xy;
  if (vL.x < 0.0) { L = -C.x; }
  if (vR.x > 1.0) { R = -C.x; }
  if (vT.y > 1.0) { T = -C.y; }
  if (vB.y < 0.0) { B = -C.y; }
  float div = 0.5 * (R - L + T - B);

  FragColor = vec4(div, 0.0, 0.0, 1.0);
}
`

const curlShader = `
precision mediump float;
precision mediump sampler2D;

uniform sampler2D uVelocity;

in highp vec2 vUv;
in highp vec2 vL;
in highp vec2 vR;
in highp vec2 vT;
in highp vec2 vB;

out vec4 FragColor;

void main () {
  float L = texture(uVelocity, vL).y;
  float R = texture(uVelocity, vR).y;
  float T = texture(uVelocity, vT).x;
  float B = texture(uVelocity, vB).x;
  float vorticity = R - L - T + B;

  FragColor = vec4(0.5 * vorticity, 0.0, 0.0, 1.0);
}
`

const vorticityShader = `
precision highp float;
precision highp sampler2D;

uniform sampler2D uVelocity;
uniform sampler2D uCurl;
uniform float curl;
uniform float dt;

in vec2 vUv;
in vec2 vL;
in vec2 vR;
in vec2 vT;
in vec2 vB;

out vec4 FragColor;

void main () {
  float L = texture(uCurl, vL).x;
  float R = texture(uCurl, vR).x;
  float T = texture(uCurl, vT).x;
  float B = texture(uCurl, vB).x;
  float C = texture(uCurl, vUv).x;
  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  force /= length(force) + 0.0001;
  force *= curl * C;
  force.y *= -1.0;
  vec2 vel = texture(uVelocity, vUv).xy;

  FragColor = vec4(vel + force * dt, 0.0, 1.0);
}
`

const pressureShader = `
precision mediump float;
precision mediump sampler2D;

uniform sampler2D uPressure;
uniform sampler2D uDivergence;

in highp vec2 vUv;
in highp vec2 vL;
in highp vec2 vR;
in highp vec2 vT;
in highp vec2 vB;

out vec4 FragColor;

void main () {
  float L = texture(uPressure, vL).x;
  float R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x;
  float B = texture(uPressure, vB).x;
  float C = texture(uPressure, vUv).x;
  float divergence = texture(uDivergence, vUv).x;
  float pressure = (L + R + B + T - divergence) * 0.25;

  FragColor = vec4(pressure, 0.0, 0.0, 1.0);
}
`

const gradientSubtractShader = `
precision mediump float;
precision mediump sampler2D;

uniform sampler2D uPressure;
uniform sampler2D uVelocity;

in highp vec2 vUv;
in highp vec2 vL;
in highp vec2 vR;
in highp vec2 vT;
in highp vec2 vB;

out vec4 FragColor;

void main () {
  float L = texture(uPressure, vL).x;
  float R = texture(uPressure, vR).x;
  float T = texture(uPressure, vT).x;
  float B = texture(uPressure, vB).x;
  vec2 velocity = texture(uVelocity, vUv).xy;
  velocity.xy -= vec2(R - L, T - B);

  FragColor = vec4(velocity, 0.0, 1.0);
}
`

type Uniforms = Record<string, { value: unknown }>

function makeMaterial(fragmentShader: string, uniforms: Uniforms) {
  return new RawShaderMaterial({
    glslVersion: GLSL3,
    uniforms,
    vertexShader: baseVertexShader,
    fragmentShader,
    blending: NoBlending,
    depthTest: false,
    depthWrite: false,
  })
}

function tell(
  { uniforms }: RawShaderMaterial,
  values: Record<string, Texture | number>
) {
  for (const [name, value] of Object.entries(values)) {
    uniforms[name]!.value = value
  }
}

export class Fluid {
  private renderer: WebGLRenderer
  private simRes: number
  private dyeRes: number
  private iterations: number

  public densityDissipation: number
  public velocityDissipation: number
  public pressureDissipation: number
  public curlStrength: number
  public radius: number

  private splats: Splat[] = []

  private density: DoubleRenderTarget
  private velocity: DoubleRenderTarget
  private pressure: DoubleRenderTarget
  private divergence: WebGLRenderTarget
  private curl: WebGLRenderTarget

  private clearMaterial: RawShaderMaterial
  public splatMaterial: RawShaderMaterial
  private advectionMaterial: RawShaderMaterial
  private divergenceMaterial: RawShaderMaterial
  private curlMaterial: RawShaderMaterial
  private vorticityMaterial: RawShaderMaterial
  private pressureMaterial: RawShaderMaterial
  private gradientSubtractMaterial: RawShaderMaterial

  private screenCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private screenTriangle = getFullscreenTriangle()
  private screen = new Mesh(this.screenTriangle)

  public uniform: { value: Texture }

  constructor(
    renderer: WebGLRenderer,
    {
      size = 128,
      dyeRes = 512,
      iterations = 3,
      densityDissipation = 0.97,
      velocityDissipation = 0.98,
      pressureDissipation = 0.8,
      curlStrength = 20,
      radius = 0.2,
    }: FluidOptions = {}
  ) {
    this.renderer = renderer
    this.simRes = size
    this.dyeRes = dyeRes
    this.iterations = iterations
    this.densityDissipation = densityDissipation
    this.velocityDissipation = velocityDissipation
    this.pressureDissipation = pressureDissipation
    this.curlStrength = curlStrength
    this.radius = radius

    this.density = getDoubleRenderTarget(dyeRes, dyeRes, NUMBERS)
    this.velocity = getDoubleRenderTarget(size, size, {
      ...NUMBERS,
      format: RGFormat,
    })
    this.pressure = getDoubleRenderTarget(size, size, SINGLE_NUMBERS)
    this.divergence = new WebGLRenderTarget(size, size, SINGLE_NUMBERS)
    this.curl = new WebGLRenderTarget(size, size, SINGLE_NUMBERS)
    this.uniform = { value: this.density.read.texture }

    const texelSize = { value: new Vector2(1 / size, 1 / size) }
    this.clearMaterial = makeMaterial(clearShader, {
      texelSize,
      uTexture: { value: null },
      value: { value: pressureDissipation },
    })
    this.splatMaterial = makeMaterial(splatShader, {
      texelSize,
      uTarget: { value: null },
      uAspect: { value: 1 },
      color: { value: new Color() },
      point: { value: new Vector2() },
      radius: { value: 1 },
    })
    this.advectionMaterial = makeMaterial(advectionShader, {
      texelSize,
      dyeTexelSize: { value: new Vector2(1 / dyeRes, 1 / dyeRes) },
      uVelocity: { value: null },
      uSource: { value: null },
      dt: { value: 0.016 },
      dissipation: { value: 1 },
    })
    this.divergenceMaterial = makeMaterial(divergenceShader, {
      texelSize,
      uVelocity: { value: null },
    })
    this.curlMaterial = makeMaterial(curlShader, {
      texelSize,
      uVelocity: { value: null },
    })
    this.vorticityMaterial = makeMaterial(vorticityShader, {
      texelSize,
      uVelocity: { value: null },
      uCurl: { value: null },
      curl: { value: curlStrength },
      dt: { value: 0.016 },
    })
    this.pressureMaterial = makeMaterial(pressureShader, {
      texelSize,
      uPressure: { value: null },
      uDivergence: { value: null },
    })
    this.gradientSubtractMaterial = makeMaterial(gradientSubtractShader, {
      texelSize,
      uPressure: { value: null },
      uVelocity: { value: null },
    })
    this.screen.frustumCulled = false
  }

  addSplat(x: number, y: number, dx: number, dy: number): void {
    this.splats.push({ x, y, dx, dy })
  }

  update(): void {
    const { renderer } = this
    const target = renderer.getRenderTarget()
    const { autoClear } = renderer
    renderer.autoClear = false

    this.addWaitingSplats()
    this.measureCurl()
    this.addVorticity()
    this.measureDivergence()
    this.fadePressure()
    this.solvePressure()
    this.subtractPressure()
    this.carry(this.velocity, this.velocityDissipation, this.simRes)
    this.carry(this.density, this.densityDissipation, this.dyeRes)
    this.uniform.value = this.density.read.texture

    renderer.autoClear = autoClear
    renderer.setRenderTarget(target)
  }

  private paint(material: RawShaderMaterial, target: WebGLRenderTarget) {
    this.screen.material = material
    this.renderer.setRenderTarget(target)
    this.renderer.render(this.screen, this.screenCamera)
  }

  private paintAndSwap(
    material: RawShaderMaterial,
    target: DoubleRenderTarget
  ) {
    this.paint(material, target.write)
    target.swap()
  }

  private addWaitingSplats() {
    for (const splat of this.splats.splice(0).reverse()) this.stamp(splat)
  }

  private stamp({ x, y, dx, dy }: Splat) {
    const { splatMaterial } = this
    splatMaterial.uniforms.point!.value.set(x, y)
    splatMaterial.uniforms.color!.value.set(dx, dy, 1)
    tell(splatMaterial, { radius: this.radius / 100 })
    for (const target of [this.velocity, this.density]) {
      tell(splatMaterial, { uTarget: target.read.texture })
      this.paintAndSwap(splatMaterial, target)
    }
  }

  private measureCurl() {
    tell(this.curlMaterial, { uVelocity: this.velocity.read.texture })
    this.paint(this.curlMaterial, this.curl)
  }

  private addVorticity() {
    tell(this.vorticityMaterial, {
      uVelocity: this.velocity.read.texture,
      uCurl: this.curl.texture,
      curl: this.curlStrength,
    })
    this.paintAndSwap(this.vorticityMaterial, this.velocity)
  }

  private measureDivergence() {
    tell(this.divergenceMaterial, { uVelocity: this.velocity.read.texture })
    this.paint(this.divergenceMaterial, this.divergence)
  }

  private fadePressure() {
    tell(this.clearMaterial, {
      uTexture: this.pressure.read.texture,
      value: this.pressureDissipation,
    })
    this.paintAndSwap(this.clearMaterial, this.pressure)
  }

  private solvePressure() {
    tell(this.pressureMaterial, { uDivergence: this.divergence.texture })
    for (let i = 0; i < this.iterations; i++) {
      tell(this.pressureMaterial, { uPressure: this.pressure.read.texture })
      this.paintAndSwap(this.pressureMaterial, this.pressure)
    }
  }

  private subtractPressure() {
    tell(this.gradientSubtractMaterial, {
      uPressure: this.pressure.read.texture,
      uVelocity: this.velocity.read.texture,
    })
    this.paintAndSwap(this.gradientSubtractMaterial, this.velocity)
  }

  private carry(
    carried: DoubleRenderTarget,
    dissipation: number,
    resolution: number
  ) {
    const { advectionMaterial } = this
    advectionMaterial.uniforms.dyeTexelSize!.value.setScalar(1 / resolution)
    tell(advectionMaterial, {
      uVelocity: this.velocity.read.texture,
      uSource: carried.read.texture,
      dissipation,
    })
    this.paintAndSwap(advectionMaterial, carried)
  }

  destroy(): null {
    const owned = [
      this.density,
      this.velocity,
      this.pressure,
      this.divergence,
      this.curl,
      this.clearMaterial,
      this.splatMaterial,
      this.advectionMaterial,
      this.divergenceMaterial,
      this.curlMaterial,
      this.vorticityMaterial,
      this.pressureMaterial,
      this.gradientSubtractMaterial,
      this.screenTriangle,
    ]
    for (const part of owned) part.dispose()
    return null
  }
}

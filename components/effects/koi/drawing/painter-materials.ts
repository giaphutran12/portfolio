import {
  type BufferGeometry,
  CustomBlending,
  DoubleSide,
  GLSL3,
  type IUniform,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  RawShaderMaterial,
} from 'three'

const PRECISION =
  'precision highp float;\nprecision highp int;\nprecision highp sampler2D;\n'

export type Uniforms = Record<string, IUniform>

export type PaintedMesh = Mesh<BufferGeometry, RawShaderMaterial>

export interface Look {
  vertex: string
  fragment: string
  uniforms: Uniforms
  /** Hair and food do not hide what is painted after them. */
  isSoft?: boolean
}

export function setValues(uniforms: Uniforms, values: Record<string, unknown>) {
  for (const [name, value] of Object.entries(values)) {
    const uniform = uniforms[name]
    if (!uniform) throw new Error(`the painter has no value called ${name}`)
    uniform.value = value
  }
}

/** `swell` pushes the skin out by so many pixels, for the black around it. */
export function paintedMesh(
  shape: BufferGeometry,
  { vertex, fragment, uniforms, isSoft = false }: Look,
  swell = 0
): PaintedMesh {
  const material = new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: PRECISION + vertex,
    fragmentShader: PRECISION + fragment,
    uniforms: { ...uniforms, swell: { value: swell } },
    side: DoubleSide,
    depthTest: true,
    depthWrite: !isSoft,
    transparent: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
    premultipliedAlpha: true,
  })
  const mesh = new Mesh(shape, material)
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  return mesh
}

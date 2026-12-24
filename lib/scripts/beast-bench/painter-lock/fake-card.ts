type Numbers = ArrayLike<number>

interface FakeProgram {
  sources: string
  values: Map<string, unknown>
}

interface FakeVertexArray {
  buffers: Map<number, unknown>
}

export interface CardCall {
  what: string
  numbers: Record<string, readonly number[]>
}

const TYPE_CODES: Record<string, number> = {
  float: 0x14_06,
  int: 0x14_04,
  vec2: 0x8b_50,
  vec3: 0x8b_51,
  vec4: 0x8b_52,
  mat3: 0x8b_5b,
  mat4: 0x8b_5c,
  sampler2D: 0x8b_5e,
}

const round = (value: number) => Number(value.toPrecision(7))

function digest(values: Numbers): readonly number[] {
  let weighted = 0
  let squares = 0
  for (let i = 0; i < values.length; i++) {
    const value = values[i] ?? 0
    weighted += value * (1 + (i % 7))
    squares += value * value
  }
  const count = Math.max(1, values.length)
  return [round(weighted / count), round(Math.sqrt(squares / count))]
}

const declared = (kind: 'uniform' | 'in', source: string) =>
  [...source.matchAll(new RegExp(`^${kind} (\\w+) (\\w+)(\\[)?`, 'gm'))].map(
    ([, type = '', name = '', isList]) => ({
      name: isList ? `${name}[0]` : name,
      type: TYPE_CODES[type] ?? 0,
      size: isList ? 11 : 1,
    })
  )

const vertexPart = ({ sources }: FakeProgram) => sources.split('\0')[0] ?? ''

const uniformsOf = ({ sources }: FakeProgram) => [
  ...new Map(
    declared('uniform', sources).map((found) => [found.name, found])
  ).values(),
]

const isNumbers = (value: unknown): value is Numbers =>
  ArrayBuffer.isView(value) || Array.isArray(value)

export function openFakeCard() {
  const calls: CardCall[] = []
  const constants = new Map<string, number>()
  const page: FakeVertexArray = { buffers: new Map() }
  let vertexArray = page
  let buffer: unknown = null
  let program: FakeProgram | null = null
  const contents = new Map<unknown, unknown>()

  const constant = (name: string) => {
    const known = constants.get(name)
    if (known !== undefined) return known
    constants.set(name, 100_000 + constants.size)
    return 100_000 + constants.size - 1
  }
  const noteDraw = (corners: number, copies: number) => {
    if (!program) throw new Error('drew without a program')
    const names = declared('in', vertexPart(program))
    const numbers: CardCall['numbers'] = { counts: [corners, copies] }
    for (const [name, value] of program.values) {
      if (isNumbers(value)) numbers[name] = digest(value)
      else if (typeof value === 'number') numbers[name] = [round(value)]
    }
    for (const [i, { name }] of names.entries()) {
      const content = contents.get(vertexArray.buffers.get(i))
      if (isNumbers(content)) numbers[`in ${name}`] = digest(content)
    }
    calls.push({ what: `draw ${names.map(({ name }) => name)}`, numbers })
  }
  const noteTexture = (...given: unknown[]) => {
    const sent = given.find((value) => value instanceof Float32Array)
    if (sent) calls.push({ what: 'numbers', numbers: { sent: digest(sent) } })
  }
  const setUniform = (place: { name: string } | null, ...given: unknown[]) => {
    const value = given.at(-1)
    if (place) {
      program?.values.set(
        place.name,
        isNumbers(value) ? Array.from(value) : value
      )
    }
  }

  const methods: Record<string, unknown> = {
    canvas: {
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      width: 1,
      height: 1,
    },
    getContextAttributes: () => ({}),
    getExtension: () => null,
    isContextLost: () => false,
    getShaderPrecisionFormat: () => ({ precision: 23 }),
    getParameter: (name: number) => {
      if (name === constant('VERSION')) return 'WebGL 2.0'
      if (name === constant('SCISSOR_BOX')) return [0, 0, 1, 1]
      if (name === constant('VIEWPORT')) return [0, 0, 1, 1]
      return 4096
    },
    createProgram: (): FakeProgram => ({ sources: '', values: new Map() }),
    createShader: () => ({ source: '' }),
    shaderSource: (shader: { source: string }, source: string) => {
      shader.source = source
    },
    attachShader: (into: FakeProgram, { source }: { source: string }) => {
      into.sources += `${source}\0`
    },
    useProgram: (used: FakeProgram | null) => {
      program = used
    },
    getProgramParameter: (asked: FakeProgram, name: number) => {
      if (name === constant('ACTIVE_UNIFORMS')) return uniformsOf(asked).length
      if (name === constant('ACTIVE_ATTRIBUTES'))
        return declared('in', vertexPart(asked)).length
      return true
    },
    getActiveUniform: (asked: FakeProgram, i: number) => uniformsOf(asked)[i],
    getActiveAttrib: (asked: FakeProgram, i: number) =>
      declared('in', vertexPart(asked))[i],
    getAttribLocation: (asked: FakeProgram, name: string) =>
      declared('in', vertexPart(asked)).findIndex((own) => own.name === name),
    getUniformLocation: (_: FakeProgram, name: string) => ({
      name: name.replace('[0]', ''),
    }),
    createVertexArray: (): FakeVertexArray => ({ buffers: new Map() }),
    bindVertexArray: (bound: FakeVertexArray | null) => {
      vertexArray = bound ?? page
    },
    bindBuffer: (_: number, bound: unknown) => {
      buffer = bound
    },
    bufferData: (_: number, data: unknown) => contents.set(buffer, data),
    bufferSubData: (_: number, _at: number, data: unknown) =>
      contents.set(buffer, data),
    vertexAttribPointer: (place: number) =>
      vertexArray.buffers.set(place, buffer),
    texImage2D: noteTexture,
    texSubImage2D: noteTexture,
    drawArrays: (_: number, _first: number, corners: number) =>
      noteDraw(corners, 1),
    drawElements: (_: number, corners: number) => noteDraw(corners, 1),
    drawElementsInstanced: (
      _: number,
      corners: number,
      _type: number,
      _first: number,
      copies: number
    ) => noteDraw(corners, copies),
  }

  const gl = new Proxy(methods, {
    get(own, name) {
      if (typeof name !== 'string') return undefined
      if (name in own) return own[name]
      if (/^[A-Z]/.test(name)) return constant(name)
      if (name.startsWith('uniform')) return setUniform
      if (name.startsWith('create')) return () => ({})
      return () => undefined
    },
    has: () => true,
  }) as unknown as WebGL2RenderingContext
  return { gl, takeCalls: () => calls.splice(0) }
}

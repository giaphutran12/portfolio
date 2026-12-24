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

class FakeCard {
  readonly calls: CardCall[] = []
  private readonly constants = new Map<string, number>()
  private readonly contents = new Map<unknown, unknown>()
  private readonly page: FakeVertexArray = { buffers: new Map() }
  private vertexArray = this.page
  private buffer: unknown = null
  private program: FakeProgram | null = null

  private constant(name: string) {
    const code = this.constants.get(name) ?? 100_000 + this.constants.size
    this.constants.set(name, code)
    return code
  }

  private noteDraw(corners: number, copies: number) {
    if (!this.program) throw new Error('drew without a program')

    const names = declared('in', vertexPart(this.program))
    const numbers: CardCall['numbers'] = { counts: [corners, copies] }
    for (const [name, value] of this.program.values) {
      if (isNumbers(value)) numbers[name] = digest(value)
      else if (typeof value === 'number') numbers[name] = [round(value)]
    }
    for (const [i, { name }] of names.entries()) {
      const content = this.contents.get(this.vertexArray.buffers.get(i))
      if (isNumbers(content)) numbers[`in ${name}`] = digest(content)
    }
    this.calls.push({ what: `draw ${names.map(({ name }) => name)}`, numbers })
  }

  private noteTexture = (...given: unknown[]) => {
    const sent = given.find((value) => value instanceof Float32Array)
    if (!sent) return

    this.calls.push({ what: 'numbers', numbers: { sent: digest(sent) } })
  }

  private setUniform = (
    place: { name: string } | null,
    ...given: unknown[]
  ) => {
    if (!place) return

    const value = given.at(-1)
    this.program?.values.set(
      place.name,
      isNumbers(value) ? Array.from(value) : value
    )
  }

  private readonly methods: Record<string, unknown> = {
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
      if (name === this.constant('VERSION')) return 'WebGL 2.0'
      const isBox = ['SCISSOR_BOX', 'VIEWPORT'].some(
        (box) => name === this.constant(box)
      )
      return isBox ? [0, 0, 1, 1] : 4096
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
      this.program = used
    },
    getProgramParameter: (asked: FakeProgram, name: number) => {
      if (name === this.constant('ACTIVE_UNIFORMS'))
        return uniformsOf(asked).length
      if (name === this.constant('ACTIVE_ATTRIBUTES'))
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
      this.vertexArray = bound ?? this.page
    },
    bindBuffer: (_: number, bound: unknown) => {
      this.buffer = bound
    },
    bufferData: (_: number, data: unknown) =>
      this.contents.set(this.buffer, data),
    bufferSubData: (_: number, _at: number, data: unknown) =>
      this.contents.set(this.buffer, data),
    vertexAttribPointer: (place: number) =>
      this.vertexArray.buffers.set(place, this.buffer),
    texImage2D: this.noteTexture,
    texSubImage2D: this.noteTexture,
    drawArrays: (_: number, _first: number, corners: number) =>
      this.noteDraw(corners, 1),
    drawElements: (_: number, corners: number) => this.noteDraw(corners, 1),
    drawElementsInstanced: (
      _: number,
      corners: number,
      _type: number,
      _first: number,
      copies: number
    ) => this.noteDraw(corners, copies),
  }

  private answer(name: string) {
    if (name in this.methods) return this.methods[name]
    if (/^[A-Z]/.test(name)) return this.constant(name)
    if (name.startsWith('uniform')) return this.setUniform
    if (name.startsWith('create')) return () => ({})
    return () => undefined
  }

  asContext() {
    return new Proxy(this.methods, {
      get: (_, name) =>
        typeof name === 'string' ? this.answer(name) : undefined,
      has: () => true,
    }) as unknown as WebGL2RenderingContext
  }
}

export function openFakeCard() {
  const card = new FakeCard()
  return { gl: card.asContext(), takeCalls: () => card.calls.splice(0) }
}

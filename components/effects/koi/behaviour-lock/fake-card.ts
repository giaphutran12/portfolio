type Sums = Map<string, number>

const FLOATS_PER_COPY = 8
const TYPES: Record<string, string> = {
  float: 'FLOAT',
  int: 'INT',
  vec2: 'FLOAT_VEC2',
  vec3: 'FLOAT_VEC3',
  vec4: 'FLOAT_VEC4',
  sampler2D: 'SAMPLER_2D',
}

const rounded = (value: number) =>
  Math.abs(value) < 1e-6 ? 0 : Number(value.toPrecision(5))

const weigh = (values: Iterable<number>) => {
  let sum = 0
  let weight = 1
  for (const value of values) {
    sum += value * weight
    weight += 0.01
  }
  return sum
}

const columns = (data: Float32Array, from: number, to: number) =>
  data.filter((_, i) => {
    const column = i % FLOATS_PER_COPY
    return column >= from && column < to
  })

interface Buffer {
  data: Float32Array
}

interface Uniform {
  name: string
  type: string
}

interface Program {
  uniforms: Uniform[]
  source: string
}

interface Drawn {
  copies?: Buffer
}

function uniformsOf(source: string): Uniform[] {
  return [...source.matchAll(/uniform (\w+) ([^;]+);/g)]
    .flatMap(([, type = '', names = '']) =>
      names.split(', ').map((name) => ({
        name: name.replace(/\[\d+\]/, ''),
        type: TYPES[type] ?? type,
      }))
    )
    .filter(({ name }) => source.split(new RegExp(`\\b${name}\\b`)).length > 2)
}

class CardState {
  buffer: Buffer = { data: new Float32Array(0) }
  mesh: Drawn = {}
  area = ''
  blending = ''
  values: Sums = new Map()
  private program: Program | null = null
  private readonly told = new Map<string, Sums>()

  use(program: Program) {
    this.program = program
    this.values = new Map()
  }

  set = (name: string | null, value: Iterable<number>) => {
    if (name) this.values.set(name, weigh(value))
  }

  note(what: string, sums: Iterable<readonly [string, number]>) {
    const known: Sums = this.told.get(what) ?? new Map()
    for (const [name, value] of sums) {
      known.set(name, (known.get(name) ?? 0) + value)
    }
    this.told.set(what, known)
  }

  get what(): string {
    const samplers = (this.program?.uniforms ?? [])
      .filter(({ type }) => type === 'SAMPLER_2D')
      .map(({ name }) => name)
    return `${samplers.sort().join(' ') || 'nothing'} on ${this.area}`
  }

  takeNotes(): string[] {
    const lines = [...this.told].map(([title, sums]) => {
      const list = [...sums].map(([name, sum]) => `${name} ${rounded(sum)}`)
      return `${title}: ${list.sort().join(', ')}`
    })
    this.told.clear()
    return lines.sort()
  }
}

const programCalls = (state: CardState) => ({
  createProgram: () => ({ source: '', uniforms: [] }),
  createShader: () => ({ source: '' }),
  shaderSource: (shader: { source: string }, source: string) => {
    shader.source = source
  },
  attachShader: (made: Program, shader: { source: string }) => {
    made.source += shader.source
    const all = uniformsOf(made.source)
    made.uniforms = [...new Map(all.map((one) => [one.name, one])).values()]
  },
  getProgramParameter: (made: Program, ask: string) =>
    ask === 'ACTIVE_UNIFORMS' ? made.uniforms.length : true,
  getActiveUniform: (made: Program, i: number) => made.uniforms[i],
  getUniformLocation: (_: unknown, name: string) => name,
  useProgram: (used: Program) => state.use(used),
  uniform1f: (name: string, value: number) => state.set(name, [value]),
  uniform1fv: state.set,
  uniform2fv: state.set,
  uniform3fv: state.set,
  uniform4fv: state.set,
})

const bufferCalls = (state: CardState) => ({
  createBuffer: () => ({ data: new Float32Array(0) }),
  bindBuffer: (_: unknown, bound: Buffer) => {
    state.buffer = bound
  },
  bufferData: (_: unknown, data: Float32Array) => {
    state.buffer.data = data.slice()
  },
  createVertexArray: () => ({}),
  bindVertexArray: (bound: Drawn | null) => {
    state.mesh = bound ?? {}
  },
  vertexAttribPointer: () => {
    state.mesh.copies = state.buffer
  },
  texSubImage2D: (...sent: unknown[]) => {
    const [, , , , width, rows] = sent as number[]
    const data = sent.at(-2) as Float32Array
    const cells = (width ?? 0) * (rows ?? 0) * 4
    state.note('a sheet of numbers', [['sum', weigh(data.subarray(0, cells))]])
  },
})

function noteCopies(state: CardState, count: number) {
  const { what, values, mesh } = state
  const isTube = what.startsWith('tubes')
  const isCalm = state.blending === 'MAX'
  const copies = mesh.copies?.data ?? new Float32Array(0)
  state.note(`copies of ${isCalm ? 'calm' : what}`, [
    ['times', 1],
    ['copies', count],
    ...values,
    ['places', isTube ? 0 : weigh(columns(copies, 0, 4))],
    ['looks', isTube || isCalm ? 0 : weigh(columns(copies, 4, 8))],
  ])
}

const drawCalls = (state: CardState) => ({
  viewport: (_: number, __: number, width: number, height: number) => {
    state.area = `${width}x${height}`
  },
  blendEquation: (how: string) => {
    state.blending = how
  },
  drawArrays: () => state.note(state.what, [['times', 1], ...state.values]),
  drawArraysInstanced: (...sent: unknown[]) =>
    noteCopies(state, sent[3] as number),
})

export function fakeCard() {
  const state = new CardState()
  const known: Record<string, unknown> = {
    canvas: { width: 1, height: 1 },
    getExtension: () => null,
    ...programCalls(state),
    ...bufferCalls(state),
    ...drawCalls(state),
  }
  const card = new Proxy(known, {
    get: (all, name: string) => {
      if (name in all) return all[name]
      return name === name.toUpperCase() ? name : () => ({})
    },
  }) as unknown as WebGL2RenderingContext

  const takeNotes = () => state.takeNotes()
  return { card, takeNotes }
}

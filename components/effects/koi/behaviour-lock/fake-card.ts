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

/** The later a number stands, the more it weighs, so a swap shows. */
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

/** Adds up everything the page tells the graphics card, picture by picture. */
export function fakeCard() {
  const told = new Map<string, Sums>()
  let program: { uniforms: Uniform[]; source: string } | null = null
  let values: Sums = new Map()
  let buffer: Buffer = { data: new Float32Array(0) }
  let mesh: { copies?: Buffer } = {}
  let area = ''
  let blending = ''

  const note = (what: string, sums: Iterable<readonly [string, number]>) => {
    const known = told.get(what) ?? new Map()
    for (const [name, value] of sums) {
      known.set(name, (known.get(name) ?? 0) + value)
    }
    told.set(what, known)
  }
  const what = () => {
    const samplers = (program?.uniforms ?? [])
      .filter(({ type }) => type === 'SAMPLER_2D')
      .map(({ name }) => name)
    return `${samplers.sort().join(' ') || 'nothing'} on ${area}`
  }
  const set = (name: string | null, value: Iterable<number>) => {
    if (name) values.set(name, weigh(value))
  }

  const known: Record<string, unknown> = {
    canvas: { width: 1, height: 1 },
    getExtension: () => null,
    createProgram: () => ({ source: '', uniforms: [] }),
    createShader: () => ({ source: '' }),
    shaderSource: (shader: { source: string }, source: string) => {
      shader.source = source
    },
    attachShader: (
      made: { source: string; uniforms: Uniform[] },
      shader: { source: string }
    ) => {
      made.source += shader.source
      const all = uniformsOf(made.source)
      made.uniforms = [...new Map(all.map((one) => [one.name, one])).values()]
    },
    getProgramParameter: (made: { uniforms: Uniform[] }, ask: string) =>
      ask === 'ACTIVE_UNIFORMS' ? made.uniforms.length : true,
    getActiveUniform: (made: { uniforms: Uniform[] }, i: number) =>
      made.uniforms[i],
    getUniformLocation: (_: unknown, name: string) => name,
    useProgram: (used: { source: string; uniforms: Uniform[] }) => {
      program = used
      values = new Map()
    },
    uniform1f: (name: string, value: number) => set(name, [value]),
    uniform1fv: set,
    uniform2fv: set,
    uniform3fv: set,
    uniform4fv: set,
    viewport: (_: number, __: number, width: number, height: number) => {
      area = `${width}x${height}`
    },
    blendEquation: (how: string) => {
      blending = how
    },
    createBuffer: () => ({ data: new Float32Array(0) }),
    bindBuffer: (_: unknown, bound: Buffer) => {
      buffer = bound
    },
    bufferData: (_: unknown, data: Float32Array) => {
      buffer.data = data.slice()
    },
    createVertexArray: () => ({}),
    bindVertexArray: (bound: { copies?: Buffer } | null) => {
      mesh = bound ?? {}
    },
    vertexAttribPointer: () => {
      mesh.copies = buffer
    },
    texSubImage2D: (...sent: unknown[]) => {
      const [, , , , width, rows] = sent as number[]
      const data = sent.at(-2) as Float32Array
      const cells = (width ?? 0) * (rows ?? 0) * 4
      note('a sheet of numbers', [['sum', weigh(data.subarray(0, cells))]])
    },
    drawArrays: () => note(what(), [['times', 1], ...values]),
    drawArraysInstanced: (
      _: unknown,
      __: number,
      ___: number,
      count: number
    ) => {
      const isTube = what().startsWith('tubes')
      const isCalm = blending === 'MAX'
      const copies = mesh.copies?.data ?? new Float32Array(0)
      note(`copies of ${isCalm ? 'calm' : what()}`, [
        ['times', 1],
        ['copies', count],
        ...values,
        ['places', isTube ? 0 : weigh(columns(copies, 0, 4))],
        ['looks', isTube || isCalm ? 0 : weigh(columns(copies, 4, 8))],
      ])
    },
  }
  const card = new Proxy(known, {
    get: (all, name: string) => {
      if (name in all) return all[name]
      return name === name.toUpperCase() ? name : () => ({})
    },
  }) as unknown as WebGL2RenderingContext

  const takeNotes = () => {
    const lines = [...told].map(([title, sums]) => {
      const list = [...sums].map(([name, sum]) => `${name} ${rounded(sum)}`)
      return `${title}: ${list.sort().join(', ')}`
    })
    told.clear()
    return lines.sort()
  }
  return { card, takeNotes }
}

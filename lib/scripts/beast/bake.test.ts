import { describe, expect, test } from 'bun:test'
import {
  type Shape,
  unpackShape,
} from '@/components/effects/koi/drawing/packed-shapes'
import { readGlb } from './glb'
import { bakeHead } from './head'
import { bakeLeg } from './leg'

const LAST_DIGIT_OF_A_SINE = 1

const loadMesh = async (name: string) =>
  readGlb(await Bun.file(`${import.meta.dir}/${name}`).arrayBuffer())

const loadBaked = async (name: string): Promise<Shape> => {
  const packed = await Bun.file(`public/pond/${name}.bin`).bytes()
  return unpackShape(Bun.gunzipSync(packed).buffer as ArrayBuffer)
}

function shareOfOtherNumbers(baked: Shape, stored: Shape): number[] {
  return stored.columns.map(({ data }, column) => {
    const others = [...data].filter(
      (value: number, i: number) =>
        Math.abs(value - (baked.columns[column]?.data[i] ?? 0)) >
        LAST_DIGIT_OF_A_SINE
    )
    return others.length / data.length
  })
}

function expectSameSurface(baked: Shape, stored: Shape) {
  expect(baked.count).toBe(stored.count)
  expect(Bun.hash(baked.corners)).toBe(Bun.hash(stored.corners))
  expect(baked.columns.map(({ wide }) => wide)).toEqual(
    stored.columns.map(({ wide }) => wide)
  )
}

describe('baking the Blender meshes', () => {
  test('gives the head the page loads, but for a few shades of an older bake', async () => {
    const stored = await loadBaked('dragon-head')
    const { shape } = bakeHead(await loadMesh('head.glb'))
    expectSameSurface(shape, stored)
    const [shades, ...places] = shareOfOtherNumbers(shape, stored).toReversed()
    expect(places).toEqual([0, 0, 0, 0, 0])
    expect(shades).toBeLessThan(0.01)
  }, 30_000)

  test('gives the leg the page loads', async () => {
    const stored = await loadBaked('dragon-leg')
    const { shape } = bakeLeg(await loadMesh('leg4.glb'))
    expectSameSurface(shape, stored)
    expect(shareOfOtherNumbers(shape, stored)).toEqual([0, 0, 0, 0])
  }, 30_000)
})

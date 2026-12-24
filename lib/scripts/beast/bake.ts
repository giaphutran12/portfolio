import { gzipSync } from 'node:zlib'
import {
  packShape,
  type Shape,
} from '@/components/effects/koi/drawing/packed-shapes'
import { readGlb } from './glb'
import { bakeHead } from './head'
import { bakeLeg } from './leg'

/**
 * Turns the two Blender meshes into the files the page loads:
 * `bun lib/scripts/beast/bake.ts`. With a third word it also writes a list of
 * places, for looking at the result.
 */
const HERE = 'lib/scripts/beast'
const read = async (name: string) =>
  readGlb(await Bun.file(`${HERE}/${name}`).arrayBuffer())

async function write(name: string, shape: Shape) {
  const packed = gzipSync(packShape(shape), { level: 9 })
  await Bun.write(`public/pond/${name}.bin`, packed)
  console.info(
    `[beast] ${name}: ${shape.count} corners, ${shape.corners.length / 3} triangles, ${(packed.length / 1024).toFixed(0)} KB`
  )
}

const head = bakeHead(await read('head.glb'))
const leg = bakeLeg(await read('leg4.glb'))
await write('dragon-head', head.shape)
await write('dragon-leg', leg.shape)
const out = Bun.argv[2]
if (out) {
  const plain = { shape: undefined }
  await Bun.write(
    out,
    JSON.stringify({
      head: { ...head, ...plain, corners: [...head.shape.corners] },
      leg: { ...leg, ...plain, corners: [...leg.shape.corners] },
    })
  )
}

import { gzipSync } from 'node:zlib'
import {
  packShape,
  type Shape,
} from '@/components/effects/koi/drawing/packed-shapes'
import { type RawMesh, readGlb } from './glb'
import { bakeHead } from './head'
import { bakeLeg } from './leg'

/**
 * Turns a Blender mesh into the file the page loads:
 * `bun lib/scripts/beast/bake.ts`.
 */
async function bake(
  from: string,
  name: string,
  shapeOf: (mesh: RawMesh) => Shape
) {
  const mesh = Bun.file(`${import.meta.dir}/${from}`)
  const shape = shapeOf(readGlb(await mesh.arrayBuffer()))
  const packed = gzipSync(packShape(shape), { level: 9 })
  await Bun.write(`public/pond/${name}.bin`, packed)
  console.info(
    `[beast] ${name}: ${shape.count} corners, ${shape.corners.length / 3} triangles, ${(packed.length / 1024).toFixed(0)} KB`
  )
}

await bake('head.glb', 'dragon-head', bakeHead)
await bake('leg4.glb', 'dragon-leg', bakeLeg)

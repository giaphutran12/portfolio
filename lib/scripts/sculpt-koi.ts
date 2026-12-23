import { gzipSync } from 'node:zlib'
import { bakeHead } from '@/components/effects/koi/sculpt/bake'
import { packHead } from '@/components/effects/koi/sculpt/file'

/** Sculpts the koi and dragon head and writes it where the page can load it. */
const OUT = Bun.argv[3] ?? 'public/pond/head.bin'
/** Fewer steps between stages is a rough but quick look: `bun … 1`. */
const STEPS = Bun.argv[2] ? Number(Bun.argv[2]) : undefined
const started = performance.now()
const head = bakeHead(STEPS)
const file = gzipSync(packHead(head), { level: 9 })
await Bun.write(OUT, file)
console.info(
  `[sculpt] ${head.kinds.length} corners, ${head.triangles.length / 3} triangles, ${head.roots.length} strokes, ${(file.length / 1024).toFixed(0)} KB, ${((performance.now() - started) / 1000).toFixed(1)} s`
)

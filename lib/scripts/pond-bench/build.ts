export {}

/**
 * Builds the bench as one file that opens in any browser:
 * `bun lib/scripts/pond-bench/build.ts bench.html`
 */
const out = Bun.argv[2] ?? 'pond-bench.html'
const built = await Bun.build({
  entrypoints: ['./lib/scripts/pond-bench/bench.ts'],
  target: 'browser',
  minify: true,
})
const [script] = built.outputs
if (!(built.success && script)) throw new Error('the bench did not build')
const code = (await script.text()).replaceAll('</script', '<\\/script')
await Bun.write(
  out,
  `<!doctype html><meta charset="utf-8"><title>Pond bench</title>
<style>
body { margin: 0; background: #0a0a08; color: #f0e8da; font: 13px/1.5 system-ui; overflow: hidden }
canvas { width: 100vw; height: 100vh; display: block }
#panel { position: fixed; top: 12px; left: 12px; width: 250px; display: flex; flex-wrap: wrap; gap: 6px }
#panel label { display: grid; grid-template-columns: 62px 1fr 52px; gap: 8px; width: 100% }
button { background: #26221b; color: inherit; border: 0; border-radius: 6px; padding: 5px 9px; cursor: pointer }
#readout { position: fixed; bottom: 12px; left: 12px; white-space: pre }
</style>
<canvas></canvas><div id="panel"></div><div id="readout"></div>
<script type="module">${code}</script>`
)
console.info(`[bench] wrote ${out}`)

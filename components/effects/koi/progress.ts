/**
 * How much of the pond is ready, 0 to 1. For now it only knows one moment:
 * the pond marks the page with `data-pond` when it opens.
 */
export function onKoiProgress(listener: (share: number) => void): () => void {
  const root = document.documentElement
  if (root.dataset.pond) {
    listener(1)
    return () => undefined
  }
  const watcher = new MutationObserver(() => {
    if (!root.dataset.pond) return
    watcher.disconnect()
    listener(1)
  })
  watcher.observe(root, { attributeFilter: ['data-pond'] })
  return () => watcher.disconnect()
}

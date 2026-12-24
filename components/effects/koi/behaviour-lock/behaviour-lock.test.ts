import { describe, expect, test } from 'bun:test'
import { firstChange, play, readRecordings, titleOf } from './fingerprint'
import { RECORDING_PATH, SCREENS } from './recording-file'
import { SCRIPTS } from './scripts'

const recordings = readRecordings(await Bun.file(RECORDING_PATH).text())

describe.each(
  SCREENS.map((screen) => [`${screen.width}x${screen.height}`, screen] as const)
)('the animal behaves as it was recorded at %s', (_, screen) => {
  test.each(SCRIPTS.map((script) => [script.name, script] as const))(
    '%s',
    (_name, script) => {
      const title = titleOf(script, screen)
      const change = firstChange(
        recordings.get(title) ?? [],
        play(script, screen)
      )
      if (change) throw new Error(`"${title}", ${change}`)
      expect(change).toBeNull()
    },
    20_000
  )
})

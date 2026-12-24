import { play, titleOf, writeRecording } from './fingerprint'
import { RECORDING_PATH, SCREENS } from './recording-file'
import { SCRIPTS } from './scripts'

const recordings = SCREENS.flatMap((screen) =>
  SCRIPTS.map((script) =>
    writeRecording(titleOf(script, screen), play(script, screen))
  )
)
await Bun.write(RECORDING_PATH, `${recordings.join('\n')}\n`)
console.info(`Recorded ${recordings.length} scripts in ${RECORDING_PATH}`)

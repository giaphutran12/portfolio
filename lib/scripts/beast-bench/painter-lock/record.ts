import { paintMoments, RECORDING } from './painted-moments'

await Bun.write(RECORDING, JSON.stringify(await paintMoments()))
console.info(`[painter] recorded what the card is told in ${RECORDING}`)

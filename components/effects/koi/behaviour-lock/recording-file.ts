import { COMPUTER, PHONE } from './page'

export const SCREENS = [COMPUTER, PHONE] as const

export const RECORDING_PATH = `${import.meta.dir}/recorded-behaviour.txt`

export function scalingCalc(value: number) {
  return `calc(((${value} * 100) / var(--device-width)) * 1vw)`
}

export function formatObject<Obj extends Record<string, unknown>>(
  obj: Obj,
  mapper: (args: [key: keyof Obj, value: Obj[keyof Obj]]) => string,
  joiner = '\n\t'
) {
  return Object.entries(obj).map(mapper).join(joiner)
}

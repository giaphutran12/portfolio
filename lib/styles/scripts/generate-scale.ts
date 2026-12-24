const scaleUtilityMap = {
  text: 'font-size',
  tracking: 'letter-spacing',
  leading: 'line-height',
  border: 'border-width',
  'border-t': 'border-top-width',
  'border-r': 'border-right-width',
  'border-b': 'border-bottom-width',
  'border-l': 'border-left-width',
  rounded: 'border-radius',
  'rounded-t': ['border-top-left-radius', 'border-top-right-radius'],
  'rounded-r': ['border-top-right-radius', 'border-bottom-right-radius'],
  'rounded-b': ['border-bottom-right-radius', 'border-bottom-left-radius'],
  'rounded-l': ['border-bottom-left-radius', 'border-top-left-radius'],
  'rounded-tl': 'border-top-left-radius',
  'rounded-tr': 'border-top-right-radius',
  'rounded-br': 'border-bottom-right-radius',
  'rounded-bl': 'border-bottom-left-radius',
}

const columnUtilityMap = {
  w: 'width',
  'min-w': 'min-width',
  'max-w': 'max-width',
  h: 'height',
  'min-h': 'min-height',
  'max-h': 'max-height',
  gap: 'gap',
  'gap-x': 'column-gap',
  'gap-y': 'row-gap',
  p: 'padding',
  px: 'padding-inline',
  py: 'padding-block',
  pt: 'padding-top',
  pr: 'padding-right',
  pl: 'padding-left',
  pb: 'padding-bottom',
  m: 'margin',
  mx: 'margin-inline',
  my: 'margin-block',
  mt: 'margin-top',
  mr: 'margin-right',
  ml: 'margin-left',
  mb: 'margin-bottom',
  top: 'top',
  right: 'right',
  bottom: 'bottom',
  left: 'left',
  inset: 'inset',
  'inset-x': 'inset-inline',
  'inset-y': 'inset-block',
}

interface Scale {
  suffix: string
  value: string
  positive: string
  negative: string
}

const PIXEL_SCALES: Scale[] = [
  {
    suffix: '*',
    value: 'calc((--value(integer) * 100) / var(--device-width) * 1vw)',
    positive: '--value(integer) * 100',
    negative: '--value(integer) * -100',
  },
  {
    suffix: 'px',
    value: 'calc(100 / var(--device-width) * 1vw)',
    positive: '100',
    negative: '-100',
  },
]

const COLUMN_SCALES: Scale[] = [
  {
    suffix: 'col-*',
    value:
      'calc((--value(integer) * var(--column-width)) + ((--value(integer) - 1) * var(--gap)))',
    positive: '--value(integer)',
    negative: '--value(integer) * -1',
  },
  {
    suffix: 'col-value',
    value: 'calc((value * var(--column-width)) + ((value - 1) * var(--gap)))',
    positive: 'value',
    negative: '-value',
  },
]

type UtilityMap = Record<string, string | string[]>

function utilitiesFor(
  name: string,
  properties: string | string[],
  scales: Scale[]
) {
  const utilities = scales.map(({ suffix, value }) => {
    const lines = [properties]
      .flat()
      .map((property) => `${property}: ${value};`)
    return `@utility dr-${name}-${suffix} {\n\t${lines.join('\n')}\n}`
  })
  const negated = scales.map(({ positive, negative }, i) =>
    utilities[i]?.replace('@utility ', '@utility -').replace(positive, negative)
  )
  return [...utilities, ...negated].join('\n')
}

const everyUtility = (utilities: UtilityMap, scales: Scale[]) =>
  Object.entries(utilities)
    .map(([name, properties]) => utilitiesFor(name, properties, scales))
    .join('\n\n')

export function generateScale() {
  const pixels = { ...scaleUtilityMap, ...columnUtilityMap }

  return `/** Custom function utilities **/
${everyUtility(pixels, PIXEL_SCALES)}

${everyUtility(columnUtilityMap, COLUMN_SCALES)}`
}

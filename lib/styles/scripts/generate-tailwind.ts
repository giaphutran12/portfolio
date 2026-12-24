import type { Config } from '../config'
import { formatObject, scalingCalc } from './utils'

const LAYOUT_UTILITIES = `@utility desktop-only {
  @media (--mobile) {
    display: none !important;
  }
}

@utility mobile-only {
  @media (--desktop) {
    display: none !important;
  }
}

@utility dr-grid {
	display: grid;
	grid-template-columns: repeat(var(--columns), 1fr);
	column-gap: var(--gap);
}

@utility dr-layout-block {
	margin-inline: auto;
  width: calc(100% - 2 * var(--safe));
}

@utility dr-layout-block-inner {
	padding-inline: var(--safe);
	width: 100%;
}

@utility dr-layout-grid {
	@apply dr-layout-block dr-grid;
}

@utility dr-layout-grid-inner {
	@apply dr-layout-block-inner dr-grid;
}`

type ThemeConfig = Pick<
  Config,
  'breakpoints' | 'colors' | 'customSizes' | 'easings' | 'fonts' | 'themes'
>

const colorLines = (colors: Record<string, string>) =>
  formatObject(colors, ([name, value]) => `--color-${name}: ${value};`)

const themeBlock = ({
  breakpoints,
  colors,
  customSizes,
  easings,
  fonts,
  themes,
}: ThemeConfig) => `/** Custom theme **/
@theme {
	--breakpoint-*: initial;
	${formatObject(breakpoints, ([name, value]) => `--breakpoint-${name}: ${value}px;`)}

  --color-*: initial;
	${colorLines(Object.values(themes)[0] ?? {})}
  ${colorLines(colors)}
    
  --spacing-*: initial;
	--spacing-0: 0;
	--spacing-safe: var(--safe);
	--spacing-gap: var(--gap);
  ${formatObject(customSizes, ([key]) => `--spacing-${key}: var(--${key});`)}

  --font-*: initial;
  ${formatObject(fonts, ([name, variableName]) => `--font-${name}: var(${variableName});`)}

  --ease-*: initial;
  ${formatObject(easings, ([name, value]) => `--ease-${name}: ${value};`)}
}`

const themeOverwrites = (themes: Config['themes']) => `
/** Custom theme overwrites **/
${formatObject(
  themes,
  ([name, value]) => `[data-theme=${name}] {
  ${colorLines(value)}
}`,
  '\n'
)}
  `

const perScreen = (property: string, mobile: unknown, desktop: unknown) =>
  `${property}: ${mobile};\n\t@variant dt { ${property}: ${desktop}; }`

function typeLine([property, value]: [string, unknown]) {
  const isFontSize = property === 'font-size'
  if (typeof value === 'number' && isFontSize) return `@apply dr-text-${value};`
  if (typeof value !== 'object') return `${property}: ${value};`

  const { mobile, desktop } = value as Record<'mobile' | 'desktop', number>
  return isFontSize
    ? perScreen(property, scalingCalc(mobile), scalingCalc(desktop))
    : perScreen(property, mobile, desktop)
}

const typeUtility = (name: string, style: object) =>
  `@utility ${name} {
  ${Object.entries(style)
    .filter(([property, value]) => property && value)
    .map(typeLine)
    .join('\n\t')}
}`

const staticUtilities = (typography: Config['typography']) => `
/** Custom static utilities **/
${Object.entries(typography)
  .map(([name, style]) => typeUtility(name, style))
  .join('\n')}

${LAYOUT_UTILITIES}`

const themeVariants = (themes: Config['themes']) => `
/** Custom variants **/
${Object.keys(themes)
  .map(
    (name) =>
      `@custom-variant ${name} (&:where([data-theme=${name}], [data-theme=${name}] *));`
  )
  .join('\n')}`

export function generateTailwind(
  config: ThemeConfig & Pick<Config, 'typography'>
) {
  return [
    themeBlock(config),
    themeOverwrites(config.themes),
    staticUtilities(config.typography),
    themeVariants(config.themes),
  ].join('\n')
}

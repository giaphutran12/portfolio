import type { Config } from '../config'
import { formatObject, scalingCalc } from './utils'

type Screen = 'mobile' | 'desktop'
type Sizes = Record<string, Record<Screen, number>>

const sizeLines = (sizes: Sizes, screen: Screen, joiner?: string) =>
  formatObject(
    sizes,
    ([name, size]) =>
      name === 'columns'
        ? `--columns: ${size[screen]};`
        : `--${name}: ${scalingCalc(size[screen])};`,
    joiner
  )

export function generateRoot({
  breakpoints,
  colors,
  customSizes,
  easings,
  layout,
  screens,
  zIndex,
}: Pick<
  Config,
  | 'breakpoints'
  | 'colors'
  | 'customSizes'
  | 'easings'
  | 'layout'
  | 'screens'
  | 'zIndex'
>) {
  return `@custom-media --hover (hover: hover);
@custom-media --mobile (width <= ${breakpoints.dt - 0.02}px);
@custom-media --desktop (width >= ${breakpoints.dt}px);
@custom-media --reduced-motion (prefers-reduced-motion: reduce);

:root {
	--device-width: ${screens.mobile.width};
	--device-height: ${screens.mobile.height};
	
	${sizeLines(layout, 'mobile')}
	
	${sizeLines(customSizes, 'mobile')}

	--layout-width: calc(100vw - (2 * var(--safe)));
	--column-width: calc((var(--layout-width) - (var(--columns) - 1) * var(--gap)) / var(--columns));
	
	${formatObject(easings, ([name, value]) => `--ease-${name}: ${value};`)}
	
	${formatObject(colors, ([name, value]) => `--color-${name}: ${value};`)}
	
	${formatObject(zIndex, ([name, value]) => `--z-${name}: ${value};`)}
	
	@variant dt {
    --device-width: ${screens.desktop.width};
    --device-height: ${screens.desktop.height};

    ${sizeLines(layout, 'desktop', '\n\t\t')}

    ${sizeLines(customSizes, 'desktop', '\n\t\t')}
	}
}
  `
}

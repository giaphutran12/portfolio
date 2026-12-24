import { functions } from './lib/styles/scripts/postcss-functions.mjs'

const presetEnvConfig = {
  autoprefixer: {
    flexbox: 'no-2009',
  },
  stage: 3,
  features: {
    'custom-properties': false,
    'custom-media-queries': true,
    'nesting-rules': true,
  },
}

const globalDataConfig = {
  files: ['./lib/styles/css/root.css'],
}

const postcssConfig = {
  plugins: {
    '@tailwindcss/postcss': {},
    '@csstools/postcss-global-data': globalDataConfig,
    'postcss-functions': { functions },
    'postcss-preset-env': presetEnvConfig,
  },
}

export default postcssConfig

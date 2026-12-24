#!/usr/bin/env bun

import * as p from '@clack/prompts'
import { orQuit } from './prompts'
import { createDir } from './utils'

interface PageOptions {
  webgl?: boolean
  sanity?: boolean
  shopify?: boolean
  theme?: string
  css?: boolean
}

export interface PageConfig {
  name: string
  options: PageOptions
}

const CANCELLED = 'Page generation cancelled'

const validatePageName = (value: string | undefined) => {
  if (!value) return 'Page name is required'
  if (/^[a-zA-Z][a-zA-Z0-9-_]*$/.test(value)) return undefined
  return 'Page name must start with a letter and contain only letters, numbers, hyphens, and underscores'
}

const askName = () =>
  p.text({
    message: 'What should the page be called?',
    placeholder: 'about, contact, products',
    validate: validatePageName,
  })

const askTheme = () =>
  p.select({
    message: 'Choose a theme for the page',
    options: [
      { value: 'dark', label: 'Dark (default)', hint: 'Standard dark theme' },
      { value: 'light', label: 'Light', hint: 'Light theme' },
      { value: 'red', label: 'Red', hint: 'Red accent theme' },
    ],
    initialValue: 'dark',
  })

const askIntegrations = () =>
  p.multiselect({
    message: 'Which integrations should this page use?',
    options: [
      { value: 'webgl', label: 'WebGL Canvas', hint: 'Enable 3D graphics' },
      { value: 'sanity', label: 'Sanity CMS', hint: 'Content management' },
      { value: 'shopify', label: 'Shopify', hint: 'E-commerce' },
    ],
    required: false,
  })

const askCss = () =>
  p.confirm({ message: 'Include a CSS module file?', initialValue: false })

export const promptPageConfig = async (): Promise<PageConfig> => {
  const name = orQuit(await askName(), CANCELLED)
  const theme = orQuit(await askTheme(), CANCELLED)
  const integrations = orQuit(await askIntegrations(), CANCELLED)
  const css = orQuit(await askCss(), CANCELLED)

  return {
    name,
    options: {
      theme,
      webgl: integrations.includes('webgl'),
      sanity: integrations.includes('sanity'),
      shopify: integrations.includes('shopify'),
      css,
    },
  }
}

const NOT_CONFIGURED_IMPORT = `import { NotConfigured } from '@/components/ui/not-configured'`

const SANITY_IMPORTS = [
  `import { isSanityConfigured } from '@/lib/integrations/check-integration'`,
  `import { sanityFetch } from 'next-sanity/live'`,
  `import { pageQuery } from '@/lib/integrations/sanity/queries'`,
  `import type { Page } from '@/lib/integrations/sanity/sanity.types'`,
  `import { generateSanityMetadata } from '@/lib/utils/metadata'`,
]

const SHOPIFY_IMPORTS = [
  `import { isShopifyConfigured } from '@/lib/integrations/check-integration'`,
  `import { Cart } from '@/lib/integrations/shopify/cart'`,
]

const importsFor = ({ sanity, shopify }: PageOptions) =>
  [
    `import type { Metadata } from 'next'`,
    `import { Wrapper } from '@/components/layout/wrapper'`,
    ...(sanity || shopify ? [NOT_CONFIGURED_IMPORT] : []),
    ...(sanity ? SANITY_IMPORTS : []),
    ...(shopify ? SHOPIFY_IMPORTS : []),
  ].join('\n')

const guardFor = (integration: 'Sanity' | 'Shopify', theme: string) =>
  `  if (!is${integration}Configured()) {
    return (
      <Wrapper theme="${theme}">
        <NotConfigured integration="${integration}" />
      </Wrapper>
    )
  }`

const fetchFor = (pageName: string) => `  const { data } = await sanityFetch({
    query: pageQuery,
    params: { slug: '${pageName}' },
  })`

const indented = (text: string) => text.replace(/^/gm, '  ')

const sectionFor = (title: string) => `      <section className="dr-py-100">
        <div className="container">
          <h1>${title}</h1>
        </div>
      </section>`

const inCart = (section: string) => `      <Cart>
${indented(section)}
      </Cart>`

const bodyFor = (pageName: string, title: string, options: PageOptions) => {
  const { webgl, sanity, shopify, theme = 'dark' } = options
  const section = sectionFor(title)
  const page = `  return (
    <Wrapper theme="${theme}"${webgl ? ' webgl' : ''}>
${shopify ? inCart(section) : section}
    </Wrapper>
  )`

  return [
    ...(sanity ? [guardFor('Sanity', theme)] : []),
    ...(shopify ? [guardFor('Shopify', theme)] : []),
    ...(sanity ? [fetchFor(pageName)] : []),
    page,
  ].join('\n\n')
}

const staticMetadata = (title: string) => `
export const metadata: Metadata = {
  title: '${title}',
  description: '${title} page description',
}`

const fallbackMetadata = (title: string) => `{
    return {
      title: '${title}',
      description: '${title} page description',
    }
  }`

const sanityMetadata = (pageName: string, title: string) => `
export async function generateMetadata(): Promise<Metadata> {
  if (!isSanityConfigured()) ${fallbackMetadata(title)}

${fetchFor(pageName)}

  if (!data) ${fallbackMetadata(title)}

  return generateSanityMetadata({
    document: data,
    url: '/${pageName}',
    type: 'website',
  })
}`

const generatePageContent = (pageName: string, options: PageOptions) => {
  const { sanity, shopify } = options
  const title = pageName.charAt(0).toUpperCase() + pageName.slice(1)
  const metadata = sanity
    ? sanityMetadata(pageName, title)
    : staticMetadata(title)

  return `${importsFor(options)}
${metadata}

export default ${sanity || shopify ? 'async ' : ''}function ${title}Page() {
${bodyFor(pageName, title, options)}
}
`
}

const writePage = async (pageName: string, options: PageOptions) => {
  const pageDir = `app/${pageName}`
  await createDir(`${pageDir}/_components`)
  await Bun.write(`${pageDir}/_components/.gitkeep`, '')
  await Bun.write(`${pageDir}/page.tsx`, generatePageContent(pageName, options))
  if (options.css) {
    await Bun.write(`${pageDir}/${pageName}.module.css`, '.container {\n}\n')
  }
}

const announcePage = (pageName: string, { css, sanity }: PageOptions) => {
  const pageDir = `app/${pageName}`
  p.log.success(`Generated files:`)
  p.log.message(`  📄 ${pageDir}/page.tsx`)
  p.log.message(`  📁 ${pageDir}/_components/`)
  if (css) p.log.message(`  🎨 ${pageDir}/${pageName}.module.css`)

  const steps = [
    `Customize ${pageDir}/page.tsx`,
    ...(sanity
      ? [`Create a "${pageName}" page in Sanity Studio at /studio`]
      : []),
    `Add components to ${pageDir}/_components/`,
    `Visit /${pageName} to see your page`,
  ].map((step, i) => `${i + 1}. ${step}`)
  p.note(`Next steps:\n  ${steps.join('\n  ')}`)
}

export const createPage = async (
  pageName: string,
  options: PageOptions
): Promise<void> => {
  const spinner = p.spinner()

  try {
    spinner.start(`Creating page structure for "${pageName}"`)
    await writePage(pageName, options)
    spinner.stop(`Page "${pageName}" generated successfully!`)
    announcePage(pageName, options)
  } catch (error) {
    spinner.stop(`Failed to generate page "${pageName}"`)
    throw error
  }
}

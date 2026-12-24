#!/usr/bin/env bun

import * as p from '@clack/prompts'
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

export const promptPageConfig = async (): Promise<PageConfig> => {
  const name = await p.text({
    message: 'What should the page be called?',
    placeholder: 'about, contact, products',
    validate: (value) => {
      if (!value) return 'Page name is required'
      if (!/^[a-zA-Z][a-zA-Z0-9-_]*$/.test(value)) {
        return 'Page name must start with a letter and contain only letters, numbers, hyphens, and underscores'
      }
      return undefined
    },
  })

  if (p.isCancel(name)) {
    p.cancel('Page generation cancelled')
    process.exit(0)
  }

  const theme = await p.select({
    message: 'Choose a theme for the page',
    options: [
      { value: 'dark', label: 'Dark (default)', hint: 'Standard dark theme' },
      { value: 'light', label: 'Light', hint: 'Light theme' },
      { value: 'red', label: 'Red', hint: 'Red accent theme' },
    ],
    initialValue: 'dark',
  })

  if (p.isCancel(theme)) {
    p.cancel('Page generation cancelled')
    process.exit(0)
  }

  const integrations = await p.multiselect({
    message: 'Which integrations should this page use?',
    options: [
      { value: 'webgl', label: 'WebGL Canvas', hint: 'Enable 3D graphics' },
      { value: 'sanity', label: 'Sanity CMS', hint: 'Content management' },
      { value: 'shopify', label: 'Shopify', hint: 'E-commerce' },
    ],
    required: false,
  })

  if (p.isCancel(integrations)) {
    p.cancel('Page generation cancelled')
    process.exit(0)
  }

  const includeCss = await p.confirm({
    message: 'Include a CSS module file?',
    initialValue: false,
  })

  if (p.isCancel(includeCss)) {
    p.cancel('Page generation cancelled')
    process.exit(0)
  }

  return {
    name,
    options: {
      theme,
      webgl: integrations.includes('webgl'),
      sanity: integrations.includes('sanity'),
      shopify: integrations.includes('shopify'),
      css: includeCss,
    },
  }
}

const generatePageContent = (
  pageName: string,
  options: PageOptions
): string => {
  const { webgl, sanity, shopify, theme = 'dark' } = options

  const title = pageName.charAt(0).toUpperCase() + pageName.slice(1)

  const imports: string[] = []
  imports.push(`import type { Metadata } from 'next'`)
  imports.push(`import { Wrapper } from '@/components/layout/wrapper'`)

  if (sanity || shopify) {
    imports.push(
      `import { NotConfigured } from '@/components/ui/not-configured'`
    )
  }

  if (sanity) {
    imports.push(
      `import { isSanityConfigured } from '@/lib/integrations/check-integration'`
    )
    imports.push(`import { sanityFetch } from 'next-sanity/live'`)
    imports.push(
      `import { pageQuery } from '@/lib/integrations/sanity/queries'`
    )
    imports.push(
      `import type { Page } from '@/lib/integrations/sanity/sanity.types'`
    )
    imports.push(
      `import { generateSanityMetadata } from '@/lib/utils/metadata'`
    )
  }

  if (shopify) {
    imports.push(
      `import { isShopifyConfigured } from '@/lib/integrations/check-integration'`
    )
    imports.push(`import { Cart } from '@/lib/integrations/shopify/cart'`)
  }

  const wrapperProps: string[] = [`theme="${theme}"`]
  if (webgl) {
    wrapperProps.push('webgl')
  }

  let componentBody: string

  if (sanity && shopify) {
    componentBody = `  if (!isSanityConfigured()) {
    return (
      <Wrapper theme="${theme}">
        <NotConfigured integration="Sanity" />
      </Wrapper>
    )
  }

  if (!isShopifyConfigured()) {
    return (
      <Wrapper theme="${theme}">
        <NotConfigured integration="Shopify" />
      </Wrapper>
    )
  }

  const { data } = await sanityFetch({
    query: pageQuery,
    params: { slug: '${pageName}' },
  })

  return (
    <Wrapper ${wrapperProps.join(' ')}>
      <Cart>
        <section className="dr-py-100">
          <div className="container">
            <h1>${title}</h1>
          </div>
        </section>
      </Cart>
    </Wrapper>
  )`
  } else if (sanity) {
    componentBody = `  if (!isSanityConfigured()) {
    return (
      <Wrapper theme="${theme}">
        <NotConfigured integration="Sanity" />
      </Wrapper>
    )
  }

  const { data } = await sanityFetch({
    query: pageQuery,
    params: { slug: '${pageName}' },
  })

  return (
    <Wrapper ${wrapperProps.join(' ')}>
      <section className="dr-py-100">
        <div className="container">
          <h1>${title}</h1>
        </div>
      </section>
    </Wrapper>
  )`
  } else if (shopify) {
    componentBody = `  if (!isShopifyConfigured()) {
    return (
      <Wrapper theme="${theme}">
        <NotConfigured integration="Shopify" />
      </Wrapper>
    )
  }

  return (
    <Wrapper ${wrapperProps.join(' ')}>
      <Cart>
        <section className="dr-py-100">
          <div className="container">
            <h1>${title}</h1>
          </div>
        </section>
      </Cart>
    </Wrapper>
  )`
  } else {
    componentBody = `  return (
    <Wrapper ${wrapperProps.join(' ')}>
      <section className="dr-py-100">
        <div className="container">
          <h1>${title}</h1>
        </div>
      </section>
    </Wrapper>
  )`
  }

  let metadataExport: string
  if (sanity) {
    metadataExport = `
export async function generateMetadata(): Promise<Metadata> {
  if (!isSanityConfigured()) {
    return {
      title: '${title}',
      description: '${title} page description',
    }
  }

  const { data } = await sanityFetch({
    query: pageQuery,
    params: { slug: '${pageName}' },
  })

  if (!data) {
    return {
      title: '${title}',
      description: '${title} page description',
    }
  }

  return generateSanityMetadata({
    document: data,
    url: '/${pageName}',
    type: 'website',
  })
}`
  } else {
    metadataExport = `
export const metadata: Metadata = {
  title: '${title}',
  description: '${title} page description',
}`
  }

  const isAsync = sanity || shopify

  return `${imports.join('\n')}
${metadataExport}

export default ${isAsync ? 'async ' : ''}function ${title}Page() {
${componentBody}
}
`
}

export const createPage = async (
  pageName: string,
  options: PageOptions
): Promise<void> => {
  const s = p.spinner()

  try {
    const pageDir = `app/${pageName}`
    const componentsDir = `${pageDir}/_components`

    s.start(`Creating page structure for "${pageName}"`)

    await createDir(pageDir)

    await createDir(componentsDir)

    await Bun.write(`${componentsDir}/.gitkeep`, '')

    const pageContent = generatePageContent(pageName, options)
    await Bun.write(`${pageDir}/page.tsx`, pageContent)

    if (options.css) {
      const cssContent = `.container {
}
`
      await Bun.write(`${pageDir}/${pageName}.module.css`, cssContent)
    }

    s.stop(`Page "${pageName}" generated successfully!`)

    p.log.success(`Generated files:`)
    p.log.message(`  📄 ${pageDir}/page.tsx`)
    p.log.message(`  📁 ${componentsDir}/`)
    if (options.css) {
      p.log.message(`  🎨 ${pageDir}/${pageName}.module.css`)
    }

    const nextSteps = [`1. Customize ${pageDir}/page.tsx`]

    if (options.sanity) {
      nextSteps.push(
        `2. Create a "${pageName}" page in Sanity Studio at /studio`
      )
    }

    nextSteps.push(
      `${nextSteps.length + 1}. Add components to ${componentsDir}/`
    )
    nextSteps.push(
      `${nextSteps.length + 1}. Visit /${pageName} to see your page`
    )

    p.note(`Next steps:\n  ${nextSteps.join('\n  ')}`)
  } catch (error) {
    s.stop(`Failed to generate page "${pageName}"`)
    throw error
  }
}

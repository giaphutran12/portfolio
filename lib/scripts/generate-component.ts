#!/usr/bin/env bun

import * as p from '@clack/prompts'
import { createDir } from './utils'

interface ComponentOptions {
  client?: boolean
  category?: string
}

export interface ComponentConfig {
  path: string
  options: ComponentOptions
}

export const promptComponentConfig = async (): Promise<ComponentConfig> => {
  const category = await p.select({
    message: 'Which category should this component belong to?',
    options: [
      {
        value: 'ui',
        label: 'UI Components',
        hint: 'Reusable primitives (buttons, inputs, etc.)',
      },
      {
        value: 'layout',
        label: 'Layout Components',
        hint: 'Site structure (navigation, footer, etc.)',
      },
      {
        value: 'effects',
        label: 'Effects Components',
        hint: 'Animations and visual enhancements',
      },
      {
        value: 'blocks',
        label: 'Block Components',
        hint: 'Pre-built page sections',
      },
    ],
  })

  if (p.isCancel(category)) {
    p.cancel('Component generation cancelled')
    process.exit(0)
  }

  const name = await p.text({
    message: 'What should the component be called?',
    placeholder: 'button, hero-section, animated-text',
    validate: (value) => {
      if (!value) return 'Component name is required'
      if (!/^[a-z][a-z0-9-]*$/.test(value)) {
        return 'Component name must be kebab-case (lowercase with hyphens)'
      }
      return undefined
    },
  })

  if (p.isCancel(name)) {
    p.cancel('Component generation cancelled')
    process.exit(0)
  }

  const componentPath = `${category}/${name}`

  const isClientComponent = await p.confirm({
    message: "Should this be a client component ('use client')?",
    initialValue: false,
  })

  if (p.isCancel(isClientComponent)) {
    p.cancel('Component generation cancelled')
    process.exit(0)
  }

  return {
    path: componentPath,
    options: {
      client: isClientComponent,
      category,
    },
  }
}

const toPascalCase = (str: string): string =>
  str
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('')

const toCamelCase = (str: string): string =>
  str
    .split('-')
    .map((word, index) =>
      index === 0 ? word : word.charAt(0).toUpperCase() + word.slice(1)
    )
    .join('')

const generateComponentContent = (
  componentName: string,
  options: ComponentOptions
): string => {
  const { client } = options
  const pascalName = toPascalCase(componentName)
  const cssClassName = toCamelCase(componentName)
  const directive = client ? `'use client'\n\n` : ''

  return `${directive}import cn from 'clsx'
import type { HTMLAttributes, ReactNode } from 'react'
import s from './${componentName}.module.css'

interface ${pascalName}Props extends HTMLAttributes<HTMLDivElement> {
  children?: ReactNode
}

export function ${pascalName}({
  children,
  className,
  ...props
}: ${pascalName}Props) {
  return (
    <div className={cn(s.${cssClassName}, className)} {...props}>
      {children}
    </div>
  )
}
`
}

const generateCssContent = (componentName: string): string => {
  const cssClassName = toCamelCase(componentName)

  return `.${cssClassName} {
}
`
}

const updateBarrelExport = async (
  componentPath: string,
  componentName: string
): Promise<void> => {
  const pathParts = componentPath.split('/')
  const category = pathParts[0] ?? 'components'
  const barrelPath = `components/${category}/index.ts`
  const pascalName = toPascalCase(componentName)

  try {
    const file = Bun.file(barrelPath)
    const exists = await file.exists()

    if (!exists) {
      const content = `export { ${pascalName} } from './${componentName}'
`
      await Bun.write(barrelPath, content)
      p.log.success(`Created barrel export: ${barrelPath}`)
      return
    }

    const content = await file.text()

    if (content.includes(`from './${componentName}'`)) {
      p.log.warn(`Component already exported in ${barrelPath}`)
      return
    }

    const lines = content.split('\n')

    let insertIndex = lines.length
    for (let i = lines.length - 1; i >= 0; i--) {
      if (lines[i]?.trim()) {
        insertIndex = i + 1
        break
      }
    }

    lines.splice(
      insertIndex,
      0,
      `export { ${pascalName} } from './${componentName}'`
    )

    await Bun.write(barrelPath, lines.join('\n'))
    p.log.success(`Updated barrel export: ${barrelPath}`)
  } catch (error) {
    p.log.warn(
      `Could not update barrel export: ${error instanceof Error ? error.message : String(error)}`
    )
  }
}

export const createComponent = async (
  componentPath: string,
  options: ComponentOptions
): Promise<void> => {
  const s = p.spinner()

  try {
    const pathParts = componentPath.split('/')
    const componentName = pathParts[pathParts.length - 1] ?? ''

    if (!/^[a-z][a-z0-9-]*$/.test(componentName)) {
      throw new Error(
        'Component name must be kebab-case (lowercase with hyphens)'
      )
    }

    const componentDir = `components/${componentPath}`

    s.start(`Generating component "${componentPath}"`)

    await createDir(componentDir)

    const componentContent = generateComponentContent(componentName, options)
    const cssContent = generateCssContent(componentName)

    await Bun.write(`${componentDir}/index.tsx`, componentContent)
    await Bun.write(`${componentDir}/${componentName}.module.css`, cssContent)

    s.stop(`Component "${componentPath}" generated successfully!`)

    p.log.success(`Created files:`)
    p.log.message(`  📄 ${componentDir}/index.tsx`)
    p.log.message(`  🎨 ${componentDir}/${componentName}.module.css`)

    await updateBarrelExport(componentPath, componentName)

    const pascalName = toPascalCase(componentName)

    p.note(
      `Next steps:\n` +
        `  1. Customize ${componentDir}/index.tsx\n` +
        `  2. Style in ${componentDir}/${componentName}.module.css\n` +
        `  3. Import: \`import { ${pascalName} } from '@/components/${componentPath}'\``
    )
  } catch (error) {
    s.stop(`Failed to create component "${componentPath}"`)
    throw error instanceof Error ? error : new Error(String(error))
  }
}

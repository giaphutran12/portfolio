#!/usr/bin/env bun

import * as p from '@clack/prompts'
import { messageOf, orQuit } from './prompts'
import { createDir } from './utils'

interface ComponentOptions {
  client?: boolean
  category?: string
}

export interface ComponentConfig {
  path: string
  options: ComponentOptions
}

const CANCELLED = 'Component generation cancelled'
const NAME_RULE = 'Component name must be kebab-case (lowercase with hyphens)'

const isKebabCase = (name: string) => /^[a-z][a-z0-9-]*$/.test(name)

const askCategory = () =>
  p.select({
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

const askName = () =>
  p.text({
    message: 'What should the component be called?',
    placeholder: 'button, hero-section, animated-text',
    validate: (value) => {
      if (!value) return 'Component name is required'
      return isKebabCase(value) ? undefined : NAME_RULE
    },
  })

const askClient = () =>
  p.confirm({
    message: "Should this be a client component ('use client')?",
    initialValue: false,
  })

export const promptComponentConfig = async (): Promise<ComponentConfig> => {
  const category = orQuit(await askCategory(), CANCELLED)
  const name = orQuit(await askName(), CANCELLED)
  const client = orQuit(await askClient(), CANCELLED)

  return { path: `${category}/${name}`, options: { client, category } }
}

const capitalize = (word: string) =>
  word.charAt(0).toUpperCase() + word.slice(1)

const toPascalCase = (name: string): string =>
  name.split('-').map(capitalize).join('')

const toCamelCase = (name: string): string => {
  const [first = '', ...rest] = name.split('-')
  return first + rest.map(capitalize).join('')
}

const generateComponentContent = (
  componentName: string,
  { client }: ComponentOptions
): string => {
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

const generateCssContent = (componentName: string): string =>
  `.${toCamelCase(componentName)} {\n}\n`

const addAfterLastLine = (content: string, line: string) => {
  const lines = content.split('\n')
  const end = lines.findLastIndex((text) => text.trim()) + 1 || lines.length
  return lines.toSpliced(end, 0, line).join('\n')
}

const exportFromBarrel = async (barrelPath: string, componentName: string) => {
  const from = `from './${componentName}'`
  const line = `export { ${toPascalCase(componentName)} } ${from}`
  const barrel = Bun.file(barrelPath)

  if (!(await barrel.exists())) {
    await Bun.write(barrelPath, `${line}\n`)
    p.log.success(`Created barrel export: ${barrelPath}`)
    return
  }

  const content = await barrel.text()
  if (content.includes(from)) {
    p.log.warn(`Component already exported in ${barrelPath}`)
    return
  }

  await Bun.write(barrelPath, addAfterLastLine(content, line))
  p.log.success(`Updated barrel export: ${barrelPath}`)
}

const updateBarrelExport = async (category: string, componentName: string) => {
  try {
    await exportFromBarrel(`components/${category}/index.ts`, componentName)
  } catch (error) {
    p.log.warn(`Could not update barrel export: ${messageOf(error)}`)
  }
}

export const createComponent = async (
  componentPath: string,
  options: ComponentOptions
): Promise<void> => {
  const spinner = p.spinner()
  const pathParts = componentPath.split('/')
  const [category = ''] = pathParts
  const componentName = pathParts.at(-1) ?? ''
  const tsxPath = `components/${componentPath}/index.tsx`
  const cssPath = `components/${componentPath}/${componentName}.module.css`

  try {
    if (!isKebabCase(componentName)) throw new Error(NAME_RULE)

    spinner.start(`Generating component "${componentPath}"`)
    await createDir(`components/${componentPath}`)
    await Bun.write(tsxPath, generateComponentContent(componentName, options))
    await Bun.write(cssPath, generateCssContent(componentName))
    spinner.stop(`Component "${componentPath}" generated successfully!`)

    p.log.success(`Created files:`)
    p.log.message(`  📄 ${tsxPath}`)
    p.log.message(`  🎨 ${cssPath}`)
    await updateBarrelExport(category, componentName)
    p.note(
      `Next steps:\n` +
        `  1. Customize ${tsxPath}\n` +
        `  2. Style in ${cssPath}\n` +
        `  3. Import: \`import { ${toPascalCase(componentName)} } from '@/components/${componentPath}'\``
    )
  } catch (error) {
    spinner.stop(`Failed to create component "${componentPath}"`)
    throw error instanceof Error ? error : new Error(String(error))
  }
}

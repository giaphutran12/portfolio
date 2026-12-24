#!/usr/bin/env bun

import * as p from '@clack/prompts'
import { createComponent, promptComponentConfig } from './generate-component'
import { createPage, promptPageConfig } from './generate-page'
import { messageOf, orQuit, runScript } from './prompts'

const generatePage = async () => {
  const { name, options } = await promptPageConfig()
  await createPage(name, options)
}

const generateComponent = async () => {
  const { path, options } = await promptComponentConfig()
  await createComponent(path, options)
}

const main = async (): Promise<void> => {
  console.clear()
  p.intro('Satūs Generator')

  const createType = orQuit(
    await p.select({
      message: 'What would you like to generate?',
      options: [
        {
          value: 'page',
          label: 'Page',
          hint: 'New route/page with layout and components',
        },
        {
          value: 'component',
          label: 'Component',
          hint: 'New reusable UI component',
        },
      ],
    }),
    'Generation cancelled'
  )

  try {
    await (createType === 'page' ? generatePage() : generateComponent())
    p.outro('Generation completed successfully! 🚀')
  } catch (error) {
    p.log.error(`Generation failed: ${messageOf(error)}`)
    process.exit(1)
  }
}

runScript(main, 'Unexpected error')

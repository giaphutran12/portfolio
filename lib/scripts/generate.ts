#!/usr/bin/env bun

import * as p from '@clack/prompts'
import { createComponent, promptComponentConfig } from './generate-component'
import { createPage, promptPageConfig } from './generate-page'

const main = async (): Promise<void> => {
  console.clear()

  p.intro('Satūs Generator')

  const createType = await p.select({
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
  })

  if (p.isCancel(createType)) {
    p.cancel('Generation cancelled')
    process.exit(0)
  }

  try {
    if (createType === 'page') {
      const { name: pageName, options } = await promptPageConfig()

      await createPage(pageName, options)
    } else if (createType === 'component') {
      const { path: componentPath, options } = await promptComponentConfig()

      await createComponent(componentPath, options)
    }

    p.outro('Generation completed successfully! 🚀')
  } catch (error) {
    p.log.error(
      `Generation failed: ${error instanceof Error ? error.message : String(error)}`
    )
    process.exit(1)
  }
}

main().catch((err) => {
  p.log.error(`Unexpected error: ${err.message}`)
  process.exit(1)
})

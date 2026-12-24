#!/usr/bin/env bun

import * as p from '@clack/prompts'
import {
  type CodeTransform,
  getIntegrationNames,
  INTEGRATION_BUNDLES,
} from './integration-bundles'
import {
  parseCliFlags,
  pathExists,
  removeDir,
  removeFile,
  resolvePath,
} from './utils'

const PROJECT_PRESETS = {
  editorial: {
    name: 'Editorial',
    description: 'Content-driven site with Sanity CMS and HubSpot forms',
    integrations: ['sanity', 'hubspot', 'mailchimp'],
  },
  studio: {
    name: 'Studio',
    description:
      'Full creative suite with WebGL, CMS, animations, and all integrations',
    integrations: [
      'sanity',
      'shopify',
      'hubspot',
      'mailchimp',
      'webgl',
      'theatre',
    ],
  },
  boutique: {
    name: 'Boutique',
    description: 'Shopify storefront with HubSpot marketing tools',
    integrations: ['shopify', 'hubspot', 'mailchimp'],
  },
  gallery: {
    name: 'Gallery',
    description:
      'Immersive e-commerce experience with 3D product showcases and CMS',
    integrations: [
      'sanity',
      'shopify',
      'hubspot',
      'mailchimp',
      'webgl',
      'theatre',
    ],
  },
  blank: {
    name: 'Blank',
    description: 'Just Next.js, styling system, and essential components',
    integrations: [],
  },
} as const

type PresetKey = keyof typeof PROJECT_PRESETS

interface SetupOptions {
  dryRun: boolean
  keepIntegrations: string[]
}

const applyCodeTransforms = async (
  transforms: CodeTransform[],
  dryRun: boolean
): Promise<number> => {
  let totalChanges = 0

  for (const transform of transforms) {
    try {
      const fullPath = resolvePath(transform.file)
      const file = Bun.file(fullPath)

      if (!(await file.exists())) continue

      let content = await file.text()
      let fileChanged = false

      for (const { regex, flags } of transform.patterns) {
        const pattern = new RegExp(regex, flags)
        const newContent = content.replace(pattern, '')

        if (newContent !== content) {
          content = newContent
          fileChanged = true
        }
      }

      if (fileChanged) {
        if (!dryRun) {
          await Bun.write(fullPath, content)
        }
        totalChanges++
      }
    } catch (error) {
      console.error(`Failed to transform ${transform.file}:`, error)
    }
  }

  return totalChanges
}

const updatePackageJson = async (
  depsToRemove: string[],
  devDepsToRemove: string[],
  dryRun: boolean
): Promise<{ deps: string[]; devDeps: string[] }> => {
  const pkgPath = resolvePath('package.json')
  const pkg = await Bun.file(pkgPath).json()

  const removedDeps: string[] = []
  const removedDevDeps: string[] = []

  for (const dep of depsToRemove) {
    if (pkg.dependencies?.[dep]) {
      if (!dryRun) {
        delete pkg.dependencies[dep]
      }
      removedDeps.push(dep)
    }
  }

  for (const dep of devDepsToRemove) {
    if (pkg.devDependencies?.[dep]) {
      if (!dryRun) {
        delete pkg.devDependencies[dep]
      }
      removedDevDeps.push(dep)
    }
  }

  if ((removedDeps.length > 0 || removedDevDeps.length > 0) && !dryRun) {
    await Bun.write(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`)
  }

  return { deps: removedDeps, devDeps: removedDevDeps }
}

const updateNextConfig = async (
  patterns: string[],
  dryRun: boolean
): Promise<number> => {
  if (patterns.length === 0) return 0

  const configPath = resolvePath('next.config.ts')
  let content = await Bun.file(configPath).text()
  let changes = 0

  for (const pattern of patterns) {
    if (pattern.includes('.')) {
      const regex = new RegExp(
        `\\s*\\{[^}]*hostname:\\s*['"]${pattern.replace('.', '\\.')}['"][^}]*\\},?`,
        'g'
      )
      const newContent = content.replace(regex, '')
      if (newContent !== content) {
        content = newContent
        changes++
      }
    }
  }

  for (const pattern of patterns) {
    if (pattern.startsWith('@')) {
      const regex = new RegExp(
        `\\s*['"]${pattern.replace('/', '\\/')}['"],?`,
        'g'
      )
      const newContent = content.replace(regex, '')
      if (newContent !== content) {
        content = newContent
        changes++
      }
    }
  }

  if (changes > 0 && !dryRun) {
    await Bun.write(configPath, content)
  }

  return changes
}

const updateEnvExample = async (
  envVars: string[],
  dryRun: boolean
): Promise<number> => {
  if (envVars.length === 0) return 0

  const envPath = resolvePath('.env.example')

  if (!(await pathExists(envPath))) return 0

  const file = Bun.file(envPath)

  let content = await file.text()
  let changes = 0

  for (const envVar of envVars) {
    const regex = new RegExp(`^${envVar}=.*$\\n?`, 'gm')
    const newContent = content.replace(regex, '')
    if (newContent !== content) {
      content = newContent
      changes++
    }
  }

  if (changes > 0 && !dryRun) {
    await Bun.write(envPath, content)
  }

  return changes
}

const updateBarrelExports = async (
  barrelExports: Array<{ file: string; pattern: string }>,
  dryRun: boolean
): Promise<number> => {
  let totalChanges = 0

  for (const { file, pattern } of barrelExports) {
    try {
      const fullPath = resolvePath(file)

      if (!(await pathExists(fullPath))) continue

      const barrelFile = Bun.file(fullPath)

      const content = await barrelFile.text()
      const lines = content.split('\n')
      const filteredLines = lines.filter(
        (line) =>
          !(line.includes(`'${pattern}'`) || line.includes(`'./${pattern}'`))
      )

      if (filteredLines.length !== lines.length) {
        if (!dryRun) {
          await Bun.write(fullPath, filteredLines.join('\n'))
        }
        totalChanges++
      }
    } catch {}
  }

  return totalChanges
}

const setup = async (options: SetupOptions): Promise<void> => {
  const { dryRun, keepIntegrations } = options
  const integrationNames = getIntegrationNames()

  const toRemove = integrationNames.filter(
    (name) => !keepIntegrations.includes(name)
  )

  if (toRemove.length === 0) {
    p.log.success('No integrations to remove. All done!')
    return
  }

  const s = p.spinner()

  const allCodeTransforms: CodeTransform[] = []
  for (const name of toRemove) {
    const bundle = INTEGRATION_BUNDLES[name]
    if (bundle?.codeTransforms) {
      allCodeTransforms.push(...bundle.codeTransforms)
    }
  }

  if (allCodeTransforms.length > 0) {
    s.start('Applying code transformations...')
    const transformChanges = await applyCodeTransforms(
      allCodeTransforms,
      dryRun
    )
    s.stop(
      transformChanges > 0
        ? `Applied ${transformChanges} code transformations`
        : 'No code transformations needed'
    )
  }

  for (const name of toRemove) {
    const bundle = INTEGRATION_BUNDLES[name]
    if (!bundle) continue

    s.start(`Removing ${bundle.name}...`)

    const removed: string[] = []

    for (const folder of bundle.folders) {
      if (await removeDir(folder, dryRun)) {
        removed.push(folder)
      }
    }

    for (const file of bundle.files) {
      if (await removeFile(file, dryRun)) {
        removed.push(file)
      }
    }

    if (removed.length > 0) {
      s.stop(`Removed ${bundle.name} (${removed.length} items)`)
    } else {
      s.stop(`${bundle.name} - nothing to remove`)
    }
  }

  const allDeps: string[] = []
  const allDevDeps: string[] = []
  const allConfigPatterns: string[] = []
  const allEnvVars: string[] = []
  const allBarrelExports: Array<{ file: string; pattern: string }> = []

  for (const name of toRemove) {
    const bundle = INTEGRATION_BUNDLES[name]
    if (!bundle) continue
    allDeps.push(...bundle.dependencies)
    allDevDeps.push(...bundle.devDependencies)
    allConfigPatterns.push(...bundle.configPatterns)
    allEnvVars.push(...bundle.envVars)
    allBarrelExports.push(...bundle.barrelExports)
  }

  if (allDeps.length > 0 || allDevDeps.length > 0) {
    s.start('Updating package.json...')
    const { deps, devDeps } = await updatePackageJson(
      allDeps,
      allDevDeps,
      dryRun
    )
    const total = deps.length + devDeps.length
    s.stop(
      total > 0
        ? `Removed ${total} dependencies from package.json`
        : 'No dependencies to remove'
    )
  }

  if (allConfigPatterns.length > 0) {
    s.start('Updating next.config.ts...')
    const changes = await updateNextConfig(allConfigPatterns, dryRun)
    s.stop(
      changes > 0
        ? `Updated next.config.ts (${changes} changes)`
        : 'No config changes needed'
    )
  }

  if (allEnvVars.length > 0) {
    s.start('Updating .env.example...')
    const changes = await updateEnvExample(allEnvVars, dryRun)
    s.stop(
      changes > 0
        ? `Removed ${changes} env vars from .env.example`
        : 'No env changes needed'
    )
  }

  if (allBarrelExports.length > 0) {
    s.start('Updating component exports...')
    const changes = await updateBarrelExports(allBarrelExports, dryRun)
    s.stop(
      changes > 0
        ? `Updated ${changes} barrel export files`
        : 'No export updates needed'
    )
  }

  if (!dryRun) {
    s.start('Updating lockfile...')
    await Bun.$`bun install`.quiet()
    s.stop('Dependencies updated')
  }
}

const main = async (): Promise<void> => {
  const { dryRun } = parseCliFlags()

  console.clear()

  p.intro('Satūs Project Setup')

  if (dryRun) {
    p.log.warn('Dry run mode - no files will be modified')
  }

  const presetOptions = [
    ...Object.entries(PROJECT_PRESETS).map(([key, preset]) => ({
      value: key,
      label: preset.name,
      hint: preset.description,
    })),
    {
      value: 'custom',
      label: 'Custom',
      hint: 'Choose individual integrations manually',
    },
  ]

  const selectedPreset = await p.select({
    message: 'What kind of project are you building?',
    options: presetOptions,
  })

  if (p.isCancel(selectedPreset)) {
    p.cancel('Setup cancelled')
    process.exit(0)
  }

  let keepIntegrations: string[] = []

  if (selectedPreset === 'custom') {
    const integrationOptions = getIntegrationNames().map((key) => ({
      value: key,
      label: INTEGRATION_BUNDLES[key]?.name ?? key,
      hint: INTEGRATION_BUNDLES[key]?.description ?? '',
    }))

    const customIntegrations = await p.multiselect({
      message:
        'Which integrations do you want to KEEP? (space to select, enter to confirm)',
      options: integrationOptions,
      required: false,
    })

    if (p.isCancel(customIntegrations)) {
      p.cancel('Setup cancelled')
      process.exit(0)
    }

    keepIntegrations = customIntegrations as string[]
  } else {
    const preset = PROJECT_PRESETS[selectedPreset as PresetKey]
    keepIntegrations = [...preset.integrations]

    p.log.step(`Selected preset: ${preset.name}`)
    p.log.message(
      `  Includes: ${keepIntegrations.length > 0 ? keepIntegrations.map((k) => INTEGRATION_BUNDLES[k]?.name).join(', ') : 'None'}`
    )
  }

  if (p.isCancel(keepIntegrations)) {
    p.cancel('Setup cancelled')
    process.exit(0)
  }

  const toRemove = getIntegrationNames().filter(
    (name) => !keepIntegrations.includes(name)
  )

  if (toRemove.length === 0) {
    p.log.success('Keeping all integrations. No changes needed!')
    p.outro('Run: bun dev')
    return
  }

  p.log.step('Summary:')

  if (keepIntegrations.length > 0) {
    p.log.message(
      `  Keep: ${keepIntegrations.map((k) => INTEGRATION_BUNDLES[k]?.name).join(', ')}`
    )
  }

  p.log.message(
    `  Remove: ${toRemove.map((k) => INTEGRATION_BUNDLES[k]?.name).join(', ')}`
  )

  const proceed = await p.confirm({
    message: dryRun ? 'Preview changes?' : 'Proceed with setup?',
  })

  if (p.isCancel(proceed) || !proceed) {
    p.cancel('Setup cancelled')
    process.exit(0)
  }

  await setup({ dryRun, keepIntegrations: keepIntegrations as string[] })

  if (dryRun) {
    p.outro('Dry run complete. Run without --dry-run to apply changes.')
  } else {
    p.note(
      'Next steps:\n' +
        '  1. Review the changes\n' +
        '  2. Update README.md with your project info\n' +
        '  3. Copy .env.example to .env.local\n' +
        '  4. Run: bun dev',
      'Setup complete!'
    )
    p.outro('Happy coding! 🚀')
  }
}

main().catch((err) => {
  p.log.error(`Setup failed: ${err.message}`)
  process.exit(1)
})

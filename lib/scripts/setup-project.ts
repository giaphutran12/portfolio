#!/usr/bin/env bun

import * as p from '@clack/prompts'
import {
  type BarrelExport,
  type CodeTransform,
  getIntegrationNames,
  INTEGRATION_BUNDLES,
  type IntegrationBundle,
} from './integration-bundles'
import { orQuit, quit, runScript, showProgress } from './prompts'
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

const CANCELLED = 'Setup cancelled'

const stripFile = async (file: string, patterns: RegExp[], dryRun: boolean) => {
  const path = resolvePath(file)
  let content = await Bun.file(path).text()
  let changes = 0

  for (const pattern of patterns) {
    const stripped = content.replace(pattern, '')
    if (stripped !== content) changes++
    content = stripped
  }

  if (changes > 0 && !dryRun) await Bun.write(path, content)
  return changes
}

const applyCodeTransforms = async (
  transforms: CodeTransform[],
  dryRun: boolean
) => {
  let changedFiles = 0

  for (const { file, patterns } of transforms) {
    try {
      if (!(await pathExists(resolvePath(file)))) continue

      const regexes = patterns.map(
        ({ regex, flags }) => new RegExp(regex, flags)
      )
      if ((await stripFile(file, regexes, dryRun)) > 0) changedFiles++
    } catch (error) {
      console.error(`Failed to transform ${file}:`, error)
    }
  }

  return changedFiles
}

const dropPackages = (
  installed: Record<string, string> | undefined,
  names: string[]
) => {
  if (!installed) return 0

  const dropped = names.filter((name) => installed[name])
  for (const name of dropped) delete installed[name]
  return dropped.length
}

const updatePackageJson = async (
  bundles: IntegrationBundle[],
  dryRun: boolean
) => {
  const path = resolvePath('package.json')
  const pkg = await Bun.file(path).json()
  const changes =
    dropPackages(
      pkg.dependencies,
      bundles.flatMap(({ dependencies }) => dependencies)
    ) +
    dropPackages(
      pkg.devDependencies,
      bundles.flatMap(({ devDependencies }) => devDependencies)
    )

  if (changes > 0 && !dryRun) {
    await Bun.write(path, `${JSON.stringify(pkg, null, 2)}\n`)
  }
  return changes
}

const imageHost = (hostname: string) =>
  new RegExp(
    `\\s*\\{[^}]*hostname:\\s*['"]${hostname.replace('.', '\\.')}['"][^}]*\\},?`,
    'g'
  )

const packageName = (name: string) =>
  new RegExp(`\\s*['"]${name.replace('/', '\\/')}['"],?`, 'g')

const updateNextConfig = (names: string[], dryRun: boolean) => {
  const patterns = [
    ...names.filter((name) => name.includes('.')).map(imageHost),
    ...names.filter((name) => name.startsWith('@')).map(packageName),
  ]
  return stripFile('next.config.ts', patterns, dryRun)
}

const updateEnvExample = async (envVars: string[], dryRun: boolean) => {
  if (!(await pathExists(resolvePath('.env.example')))) return 0

  const patterns = envVars.map((name) => new RegExp(`^${name}=.*$\\n?`, 'gm'))
  return stripFile('.env.example', patterns, dryRun)
}

const dropBarrelExport = async (
  { file, pattern }: BarrelExport,
  dryRun: boolean
) => {
  const path = resolvePath(file)
  if (!(await pathExists(path))) return false

  const lines = (await Bun.file(path).text()).split('\n')
  const kept = lines.filter(
    (line) =>
      !(line.includes(`'${pattern}'`) || line.includes(`'./${pattern}'`))
  )
  if (kept.length === lines.length) return false

  if (!dryRun) await Bun.write(path, kept.join('\n'))
  return true
}

const updateBarrelExports = async (
  barrelExports: BarrelExport[],
  dryRun: boolean
) => {
  let changes = 0
  for (const barrelExport of barrelExports) {
    const isDropped = await dropBarrelExport(barrelExport, dryRun).catch(
      () => false
    )
    if (isDropped) changes++
  }
  return changes
}

const removeBundleFiles = async (
  { folders, files }: IntegrationBundle,
  dryRun: boolean
) => {
  let removed = 0
  for (const folder of folders) if (await removeDir(folder, dryRun)) removed++
  for (const file of files) if (await removeFile(file, dryRun)) removed++
  return removed
}

const stripSource = async (bundles: IntegrationBundle[], dryRun: boolean) => {
  const transforms = bundles.flatMap(({ codeTransforms }) => codeTransforms)
  if (transforms.length > 0) {
    await showProgress(
      'Applying code transformations...',
      () => applyCodeTransforms(transforms, dryRun),
      (changes) =>
        changes > 0
          ? `Applied ${changes} code transformations`
          : 'No code transformations needed'
    )
  }

  for (const bundle of bundles) {
    await showProgress(
      `Removing ${bundle.name}...`,
      () => removeBundleFiles(bundle, dryRun),
      (removed) =>
        removed > 0
          ? `Removed ${bundle.name} (${removed} items)`
          : `${bundle.name} - nothing to remove`
    )
  }
}

const stripSettings = async (bundles: IntegrationBundle[], dryRun: boolean) => {
  const hasPackages = bundles.some(
    ({ dependencies, devDependencies }) =>
      dependencies.length + devDependencies.length > 0
  )
  if (hasPackages) {
    await showProgress(
      'Updating package.json...',
      () => updatePackageJson(bundles, dryRun),
      (changes) =>
        changes > 0
          ? `Removed ${changes} dependencies from package.json`
          : 'No dependencies to remove'
    )
  }

  const configNames = bundles.flatMap(({ configPatterns }) => configPatterns)
  if (configNames.length > 0) {
    await showProgress(
      'Updating next.config.ts...',
      () => updateNextConfig(configNames, dryRun),
      (changes) =>
        changes > 0
          ? `Updated next.config.ts (${changes} changes)`
          : 'No config changes needed'
    )
  }
}

const stripLists = async (bundles: IntegrationBundle[], dryRun: boolean) => {
  const envVars = bundles.flatMap((bundle) => bundle.envVars)
  if (envVars.length > 0) {
    await showProgress(
      'Updating .env.example...',
      () => updateEnvExample(envVars, dryRun),
      (changes) =>
        changes > 0
          ? `Removed ${changes} env vars from .env.example`
          : 'No env changes needed'
    )
  }

  const barrelExports = bundles.flatMap((bundle) => bundle.barrelExports)
  if (barrelExports.length > 0) {
    await showProgress(
      'Updating component exports...',
      () => updateBarrelExports(barrelExports, dryRun),
      (changes) =>
        changes > 0
          ? `Updated ${changes} barrel export files`
          : 'No export updates needed'
    )
  }
}

const removeIntegrations = async (names: string[], dryRun: boolean) => {
  const bundles = names.flatMap((name) => INTEGRATION_BUNDLES[name] ?? [])
  await stripSource(bundles, dryRun)
  await stripSettings(bundles, dryRun)
  await stripLists(bundles, dryRun)
  if (dryRun) return

  await showProgress(
    'Updating lockfile...',
    () => Bun.$`bun install`.quiet(),
    () => 'Dependencies updated'
  )
}

const titlesOf = (names: string[]) =>
  names.map((name) => INTEGRATION_BUNDLES[name]?.name).join(', ')

const askPreset = () =>
  p.select({
    message: 'What kind of project are you building?',
    options: [
      ...Object.entries(PROJECT_PRESETS).map(
        ([value, { name, description }]) => ({
          value,
          label: name,
          hint: description,
        })
      ),
      {
        value: 'custom',
        label: 'Custom',
        hint: 'Choose individual integrations manually',
      },
    ],
  })

const askIntegrations = () =>
  p.multiselect({
    message:
      'Which integrations do you want to KEEP? (space to select, enter to confirm)',
    options: Object.entries(INTEGRATION_BUNDLES).map(
      ([value, { name, description }]) => ({
        value,
        label: name,
        hint: description,
      })
    ),
    required: false,
  })

const chooseIntegrations = async (): Promise<string[]> => {
  const choice = orQuit(await askPreset(), CANCELLED)
  if (choice === 'custom') return orQuit(await askIntegrations(), CANCELLED)

  const { name, integrations } = PROJECT_PRESETS[choice as PresetKey]
  p.log.step(`Selected preset: ${name}`)
  p.log.message(`  Includes: ${titlesOf([...integrations]) || 'None'}`)
  return [...integrations]
}

const showSummary = (kept: string[], removed: string[]) => {
  p.log.step('Summary:')
  if (kept.length > 0) p.log.message(`  Keep: ${titlesOf(kept)}`)
  p.log.message(`  Remove: ${titlesOf(removed)}`)
}

const sayGoodbye = (dryRun: boolean) => {
  if (dryRun) {
    p.outro('Dry run complete. Run without --dry-run to apply changes.')
    return
  }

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

const main = async (): Promise<void> => {
  const { dryRun } = parseCliFlags()

  console.clear()
  p.intro('Satūs Project Setup')
  if (dryRun) p.log.warn('Dry run mode - no files will be modified')

  const kept = await chooseIntegrations()
  const removed = getIntegrationNames().filter((name) => !kept.includes(name))
  if (removed.length === 0) {
    p.log.success('Keeping all integrations. No changes needed!')
    p.outro('Run: bun dev')
    return
  }

  showSummary(kept, removed)
  const message = dryRun ? 'Preview changes?' : 'Proceed with setup?'
  if (!orQuit(await p.confirm({ message }), CANCELLED)) quit(CANCELLED)

  await removeIntegrations(removed, dryRun)
  sayGoodbye(dryRun)
}

runScript(main, 'Setup failed')

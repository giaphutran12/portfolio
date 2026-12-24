#!/usr/bin/env bun

import * as p from '@clack/prompts'
import { getConfiguredIntegrations } from '@/integrations/check-integration'
import { orQuit, quit, runScript, showProgress } from './prompts'
import {
  parseCliFlags,
  pathExists,
  removeDir,
  removeFile,
  resolvePath,
} from './utils'

const CANCELLED = 'Handoff cancelled'

const BRANDING_FILES = [
  'components/ui/darkroom.svg',
  'public/opengraph-image.jpg',
  'public/twitter-image.jpg',
  'app/opengraph-image.jpg',
  'app/twitter-image.jpg',
  'app/apple-icon.png',
  'app/icon.svg',
]

const ALWAYS_KEPT_VARS = [
  /^NEXT_PUBLIC_BASE_URL$/,
  /^NEXT_PUBLIC_GOOGLE_/,
  /^NEXT_PUBLIC_FACEBOOK_/,
  /^CLOUDFLARE_/,
  /^SOURCE_MAPS$/,
]

const INTEGRATION_VARS: Record<string, RegExp[]> = {
  Sanity: [/^NEXT_PUBLIC_SANITY_/, /^SANITY_/],
  Shopify: [/^SHOPIFY_/],
  HubSpot: [/^HUBSPOT_/, /^NEXT_PUBLIC_HUBSPOT_/],
  Mailchimp: [/^MAILCHIMP_/],
}

const ACTIONS = {
  removeBranding: {
    label: 'Remove Satūs branding',
    hint: 'Remove logos, default images, and Satūs references',
  },
  updatePackageJson: {
    label: 'Update package.json',
    hint: 'Update name and description for the project',
  },
  cleanupEnvVars: {
    label: 'Clean environment variables',
    hint: 'Remove unused integration env vars from .env.example',
  },
  removeExamples: {
    label: 'Remove example pages',
    hint: 'Removes app/(examples)/ directory',
  },
  swapReadme: {
    label: 'Swap README',
    hint: 'Replace README.md with production version',
  },
  generateInventory: {
    label: 'Generate inventory',
    hint: 'Create component and page inventory',
  },
  generateChecklist: {
    label: 'Generate checklist',
    hint: 'Create deployment checklist',
  },
}

type Action = keyof typeof ACTIONS

const orReportFailure = async (task: string, work: () => Promise<boolean>) => {
  try {
    return await work()
  } catch (error) {
    p.log.error(`Failed to ${task}: ${error}`)
    return false
  }
}

const removeBranding = async (dryRun: boolean) => {
  let hasRemoved = false
  for (const file of BRANDING_FILES) {
    if (await removeFile(file, dryRun)) hasRemoved = true
  }
  return hasRemoved
}

const slugOf = (projectName: string) =>
  projectName
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')

const updatePackageJson = async (projectName: string, dryRun: boolean) => {
  const path = resolvePath('package.json')
  const pkg = await Bun.file(path).json()
  const name = slugOf(projectName)
  const description = `${projectName} - Built with Next.js`
  if (pkg.name === name && pkg.description === description) return false

  Object.assign(pkg, { name, description })
  if (!dryRun) await Bun.write(path, `${JSON.stringify(pkg, null, 2)}\n`)
  return true
}

const cleanupEnvVars = async (dryRun: boolean) => {
  const path = resolvePath('.env.example')
  if (!(await pathExists(path))) return false

  const keptVars = [
    ...ALWAYS_KEPT_VARS,
    ...getConfiguredIntegrations().flatMap(
      (name) => INTEGRATION_VARS[name] ?? []
    ),
  ]
  const isKept = (line: string) => {
    const text = line.trim()
    if (!text || text.startsWith('#')) return true
    const [name = ''] = text.split('=')
    return keptVars.some((pattern) => pattern.test(name))
  }

  const content = await Bun.file(path).text()
  const cleaned = content.split('\n').filter(isKept).join('\n')
  if (cleaned === content) return false

  if (!dryRun) await Bun.write(path, cleaned)
  return true
}

const swapReadme = async (projectName: string, dryRun: boolean) => {
  const production = resolvePath('PROD-README.md')
  const readme = resolvePath('README.md')
  if (!(await pathExists(production))) {
    p.log.warn('PROD-README.md not found, skipping README swap')
    return false
  }

  const content = (await Bun.file(production).text())
    .replace(/\[PROJECT NAME\]/g, projectName)
    .replace(/\[your-domain\.com\]/g, 'your-domain.com')
  if (dryRun) return true

  await Bun.write(
    resolvePath('README.original.md'),
    await Bun.file(readme).text()
  )
  await Bun.write(readme, content)
  await removeFile('PROD-README.md')
  return true
}

const section = (title: string, lines: string[]) => [
  `## ${title}`,
  '',
  ...lines,
]

const todo = (title: string, tasks: string[]) =>
  section(title, [...tasks.map((task) => `- [ ] ${task}`), ''])

const generatedToday = () =>
  `Generated: ${new Date().toISOString().split('T')[0]}`

const listFiles = async (
  folder: string,
  pattern: string,
  lineFor: (file: string) => string,
  kind: string
) => {
  try {
    const cwd = resolvePath(folder)
    const files = await Array.fromAsync(new Bun.Glob(pattern).scan({ cwd }))
    return files.sort().map(lineFor)
  } catch {
    return [`- Could not scan ${kind}`]
  }
}

const listComponents = (folder: string, kind: string) =>
  listFiles(
    `components/${folder}`,
    '*/index.tsx',
    (file) => `- \`${file.replace('/index.tsx', '')}\``,
    kind
  )

const listPages = async () => {
  const pages = await listFiles(
    'app',
    '**/page.tsx',
    (file) =>
      `- \`/${file.replace('/page.tsx', '').replace('page.tsx', '/')}\``,
    'pages'
  )
  return pages.filter((line) => !line.includes('(examples)'))
}

const generateInventory = async (dryRun: boolean) => {
  const integrations = getConfiguredIntegrations().map((name) => `- ${name}`)
  const active = integrations.length > 0 ? integrations : ['- None configured']
  const ui = await listComponents('ui', 'components')
  const layout = await listComponents('layout', 'layout components')
  const effects = await listComponents('effects', 'effect components')

  const inventory = [
    '# Component Inventory',
    '',
    generatedToday(),
    '',
    ...section('Active Integrations', [...active, '']),
    ...section('UI Components', [...ui, '']),
    ...section('Layout Components', [...layout, '']),
    ...section('Effect Components', [...effects, '']),
    ...section('Pages', await listPages()),
  ]
  if (!dryRun) {
    await Bun.write(resolvePath('INVENTORY.md'), inventory.join('\n'))
  }
}

const PRE_DEPLOYMENT = todo('Pre-Deployment', [
  'All environment variables configured in hosting platform',
  'Custom domain configured',
  'SSL certificate active',
  'Build passes without errors (`bun run build`)',
  'TypeScript passes without errors (`bun typecheck`)',
])

const INTEGRATION_TODOS = {
  Sanity: todo('Sanity CMS', [
    'Production dataset selected',
    'CORS origins configured for production domain',
    'Webhook configured for revalidation\n  - URL: `https://your-domain.com/api/revalidate`',
    'API tokens rotated for production',
  ]),
  Shopify: todo('Shopify', [
    'Storefront API access token configured',
    'Webhooks configured for product/collection updates',
    'Test checkout flow in production',
  ]),
  HubSpot: todo('HubSpot', [
    'API access token configured',
    'Form IDs updated for production forms',
    'Test form submissions',
  ]),
}

const LAUNCH_TODOS = [
  ...todo('Performance', [
    'Lighthouse score > 90 for Performance',
    'Lighthouse score > 90 for Accessibility',
    'Images optimized and using next/image',
    'No console errors in production',
  ]),
  ...todo('SEO', [
    'Meta titles and descriptions set for all pages',
    'Open Graph images configured',
    'robots.txt configured correctly',
    'sitemap.xml generating correctly',
    'Canonical URLs set',
  ]),
  ...todo('Analytics', [
    'Google Analytics or Tag Manager configured',
    'Cookie consent implemented (if required)',
    'Privacy policy page exists',
  ]),
  ...todo('Post-Deployment', [
    'Verify all pages load correctly',
    'Test all forms and interactions',
    'Verify analytics receiving data',
    'Test on mobile devices',
    'Test in different browsers',
  ]),
]

const generateChecklist = async (projectName: string, dryRun: boolean) => {
  const integrations = getConfiguredIntegrations()
  const checklist = [
    `# ${projectName} - Deployment Checklist`,
    '',
    generatedToday(),
    '',
    ...PRE_DEPLOYMENT,
    ...Object.entries(INTEGRATION_TODOS).flatMap(([name, tasks]) =>
      integrations.includes(name) ? tasks : []
    ),
    ...LAUNCH_TODOS,
  ]
  if (!dryRun) {
    await Bun.write(
      resolvePath('DEPLOYMENT-CHECKLIST.md'),
      checklist.join('\n')
    )
  }
}

interface Step {
  action: Action
  title: string
  work: () => Promise<boolean>
  done: string
  skipped: string
}

const stepsFor = (projectName: string, dryRun: boolean): Step[] => [
  {
    action: 'removeBranding',
    title: 'Removing Satūs branding...',
    work: () => removeBranding(dryRun),
    done: 'Removed branding assets',
    skipped: 'No branding assets to remove',
  },
  {
    action: 'updatePackageJson',
    title: 'Updating package.json...',
    work: () =>
      orReportFailure('update package.json', () =>
        updatePackageJson(projectName, dryRun)
      ),
    done: 'Updated package.json',
    skipped: 'No package.json changes needed',
  },
  {
    action: 'cleanupEnvVars',
    title: 'Cleaning up environment variables...',
    work: () =>
      orReportFailure('cleanup environment variables', () =>
        cleanupEnvVars(dryRun)
      ),
    done: 'Cleaned up environment variables',
    skipped: 'No env vars to clean',
  },
  {
    action: 'removeExamples',
    title: 'Removing example pages...',
    work: () => removeDir('app/(examples)', dryRun),
    done: 'Removed example pages',
    skipped: 'No example pages to remove',
  },
  {
    action: 'swapReadme',
    title: 'Swapping README...',
    work: () =>
      orReportFailure('swap README', () => swapReadme(projectName, dryRun)),
    done: 'README swapped with production version',
    skipped: 'README swap skipped',
  },
]

const runHandoff = async (
  projectName: string,
  actions: Action[],
  dryRun: boolean
) => {
  for (const step of stepsFor(projectName, dryRun)) {
    if (!actions.includes(step.action)) continue
    await showProgress(step.title, step.work, (hasChanged) =>
      hasChanged ? step.done : step.skipped
    )
  }

  await showProgress(
    'Generating component inventory...',
    () => generateInventory(dryRun),
    () => 'Component inventory generated'
  )
  await showProgress(
    'Generating deployment checklist...',
    () => generateChecklist(projectName, dryRun),
    () => 'Deployment checklist generated'
  )
}

const askProjectName = () =>
  p.text({
    message: 'What is the project name?',
    placeholder: 'My Project',
    validate: (value) => (value ? undefined : 'Project name is required'),
  })

const askActions = () => {
  const names = Object.keys(ACTIONS) as Action[]
  return p.multiselect({
    message: 'What would you like to do?',
    options: names.map((value) => ({ value, ...ACTIONS[value] })),
    initialValues: names,
  })
}

const sayGoodbye = (dryRun: boolean) => {
  if (dryRun) {
    p.outro('Dry run complete. Run without --dry-run to apply changes.')
    return
  }

  p.note(
    'Generated files:\n' +
      '  - INVENTORY.md (component list)\n' +
      '  - DEPLOYMENT-CHECKLIST.md (launch tasks)\n' +
      '  - README.original.md (backup)\n\n' +
      'Next steps:\n' +
      '  1. Review generated files\n' +
      '  2. Update README with project-specific info\n' +
      '  3. Complete the deployment checklist\n' +
      '  4. Push to client repository',
    'Handoff complete!'
  )
  p.outro('Ready for client delivery!')
}

const main = async (): Promise<void> => {
  const { dryRun } = parseCliFlags()

  console.clear()
  p.intro('Satūs Client Handoff')
  if (dryRun) p.log.warn('Dry run mode - no files will be modified')

  const projectName = orQuit(await askProjectName(), CANCELLED)
  const actions = orQuit(await askActions(), CANCELLED)
  p.log.step('Summary:')
  p.log.message(`  Project: ${projectName}`)
  p.log.message(`  Actions: ${actions.join(', ')}`)

  const message = dryRun
    ? 'Preview changes?'
    : 'Proceed with handoff preparation?'
  if (!orQuit(await p.confirm({ message }), CANCELLED)) quit(CANCELLED)

  await runHandoff(projectName, actions, dryRun)
  sayGoodbye(dryRun)
}

runScript(main, 'Handoff failed')

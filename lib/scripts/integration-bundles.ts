export interface BarrelExport {
  file: string
  pattern: string
}

export interface CodeTransform {
  file: string
  patterns: Array<{
    regex: string
    flags: string
  }>
}

export interface IntegrationBundle {
  name: string
  description: string
  dependencies: string[]
  devDependencies: string[]
  folders: string[]
  files: string[]
  configPatterns: string[]
  envVars: string[]
  barrelExports: BarrelExport[]
  codeTransforms: CodeTransform[]
}

const everyMatchOf = (...regexes: string[]) =>
  regexes.map((regex) => ({ regex, flags: 'gm' }))

export const INTEGRATION_BUNDLES: Record<string, IntegrationBundle> = {
  sanity: {
    name: 'Sanity CMS',
    description: 'Headless CMS with visual editing and real-time collaboration',
    dependencies: [
      '@portabletext/react',
      '@sanity/asset-utils',
      '@sanity/image-url',
      '@sanity/visual-editing',
      'next-sanity',
    ],
    devDependencies: ['@sanity/vision', 'sanity'],
    folders: [
      'lib/integrations/sanity',
      'app/studio',
      'app/(examples)/sanity',
      'components/ui/sanity-image',
    ],
    files: [],
    configPatterns: ['cdn.sanity.io', '@sanity'],
    envVars: [
      'NEXT_PUBLIC_SANITY_PROJECT_ID',
      'NEXT_PUBLIC_SANITY_DATASET',
      'NEXT_PUBLIC_SANITY_STUDIO_URL',
      'SANITY_API_WRITE_TOKEN',
    ],
    barrelExports: [
      { file: 'components/ui/index.ts', pattern: 'sanity-image' },
    ],
    codeTransforms: [],
  },

  shopify: {
    name: 'Shopify',
    description: 'E-commerce platform integration with cart and checkout',
    dependencies: [],
    devDependencies: [],
    folders: ['lib/integrations/shopify', 'app/(examples)/shopify'],
    files: [],
    configPatterns: ['cdn.shopify.com'],
    envVars: [
      'SHOPIFY_STORE_DOMAIN',
      'SHOPIFY_STOREFRONT_ACCESS_TOKEN',
      'SHOPIFY_CUSTOMER_ACCOUNT_API_CLIENT_ID',
      'SHOPIFY_CUSTOMER_ACCOUNT_API_URL',
    ],
    barrelExports: [],
    codeTransforms: [],
  },

  hubspot: {
    name: 'HubSpot',
    description: 'Marketing forms and newsletter integration',
    dependencies: [],
    devDependencies: ['@hubspot/api-client'],
    folders: ['lib/integrations/hubspot', 'app/(examples)/hubspot'],
    files: [],
    configPatterns: [],
    envVars: ['HUBSPOT_ACCESS_TOKEN', 'NEXT_PUBLIC_HUBSPOT_PORTAL_ID'],
    barrelExports: [],
    codeTransforms: [],
  },

  mailchimp: {
    name: 'Mailchimp',
    description: 'Email marketing and newsletter subscriptions',
    dependencies: [],
    devDependencies: [],
    folders: ['lib/integrations/mailchimp'],
    files: [],
    configPatterns: [],
    envVars: [
      'MAILCHIMP_API_KEY',
      'MAILCHIMP_SERVER_PREFIX',
      'MAILCHIMP_AUDIENCE_ID',
    ],
    barrelExports: [],
    codeTransforms: [],
  },

  webgl: {
    name: 'WebGL / 3D',
    description: 'Three.js and React Three Fiber for 3D graphics',
    dependencies: [
      '@react-three/drei',
      '@react-three/fiber',
      'postprocessing',
      'three',
      'tunnel-rat',
    ],
    devDependencies: ['@types/three'],
    folders: [
      'lib/webgl',
      'app/(examples)/r3f',
      'components/effects/animated-gradient',
    ],
    files: [],
    configPatterns: ['@react-three', 'three', 'postprocessing'],
    envVars: [],
    barrelExports: [
      { file: 'components/effects/index.ts', pattern: 'animated-gradient' },
    ],
    codeTransforms: [
      {
        file: 'lib/features/index.tsx',
        patterns: everyMatchOf(
          'const LazyGlobalCanvas = dynamic\\([\\s\\S]*?\\{ ssr: false \\}\\s*\\)\\s*',
          '\\s*<LazyGlobalCanvas(?:\\s+[^>]*)?\\s*/>'
        ),
      },
      {
        file: 'lib/dev/cmdo.tsx',
        patterns: everyMatchOf(
          '\\s*<OrchestraToggle id="webgl" defaultValue=\\{true\\}>\\s*🧊\\s*</OrchestraToggle>'
        ),
      },
      {
        file: 'components/layout/wrapper/index.tsx',
        patterns: everyMatchOf(
          "import \\{ Canvas \\} from '@/webgl/components/canvas'\\n",
          '\\n  webgl\\?: boolean',
          '\\n  webgl = false,',
          '<Canvas root=\\{webgl\\}>',
          '</Canvas>'
        ),
      },
    ],
  },

  theatre: {
    name: 'Theatre.js',
    description: 'Animation debugging and timeline editor',
    dependencies: [],
    devDependencies: ['@theatre/core', '@theatre/studio'],
    folders: ['lib/dev/theatre', 'public/config'],
    files: [],
    configPatterns: [],
    envVars: [],
    barrelExports: [],
    codeTransforms: [
      {
        file: 'lib/dev/index.tsx',
        patterns: everyMatchOf(
          'const Studio = dynamic\\([\\s\\S]*?\\{ ssr: false \\}\\s*\\)\\s*',
          '\\s*\\{studio && <Studio />\\}'
        ),
      },
      {
        file: 'lib/dev/cmdo.tsx',
        patterns: everyMatchOf(
          '\\s*<OrchestraToggle id="studio">⚙️</OrchestraToggle>'
        ),
      },
    ],
  },
}

export const getIntegrationNames = () => Object.keys(INTEGRATION_BUNDLES)

export const getBundle = (name: string) => INTEGRATION_BUNDLES[name]

export const getDependenciesForIntegrations = (integrations: string[]) => {
  const bundles = integrations.flatMap((name) => getBundle(name) ?? [])
  const unique = (names: string[]) => [...new Set(names)]

  return {
    dependencies: unique(bundles.flatMap((bundle) => bundle.dependencies)),
    devDependencies: unique(
      bundles.flatMap((bundle) => bundle.devDependencies)
    ),
  }
}

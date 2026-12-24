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
        patterns: [
          {
            regex:
              'const LazyGlobalCanvas = dynamic\\([\\s\\S]*?\\{ ssr: false \\}\\s*\\)\\s*',
            flags: 'gm',
          },
          {
            regex:
              '\\s*\\{/\\* WebGL/WebGPU Canvas - lazy loaded, only mounts when <Wrapper webgl> is used \\*/\\}\\n\\s*<LazyGlobalCanvas(?:\\s+[^>]*)?\\s*/>',
            flags: 'gm',
          },
        ],
      },
      {
        file: 'lib/dev/cmdo.tsx',
        patterns: [
          {
            regex:
              '\\s*<OrchestraToggle id="webgl" defaultValue=\\{true\\}>\\s*🧊\\s*</OrchestraToggle>',
            flags: 'gm',
          },
        ],
      },
      {
        file: 'components/layout/wrapper/index.tsx',
        patterns: [
          {
            regex: "import \\{ Canvas \\} from '@/webgl/components/canvas'\\n",
            flags: 'gm',
          },
          {
            regex:
              '\\n  /\\*\\*\\n   \\* Enable WebGL for this page\\.[\\s\\S]*?\\*/\\n  webgl\\?: boolean',
            flags: 'gm',
          },
          {
            regex: '\\n  webgl = false,',
            flags: 'gm',
          },
          {
            regex: '<Canvas root=\\{webgl\\}>',
            flags: 'gm',
          },
          {
            regex: '</Canvas>',
            flags: 'gm',
          },
          {
            regex:
              '\\n \\* @example\\n \\* ```tsx\\n \\* // With WebGL content[\\s\\S]*?\\* ```',
            flags: 'gm',
          },
          {
            regex:
              '\\n \\* @param props\\.webgl - Whether to activate WebGL for this page',
            flags: 'gm',
          },
          {
            regex:
              "\\n \\* When `webgl` is true[\\s\\S]*?\\* - \\*\\*Zero overhead\\*\\*: Non-WebGL pages don't trigger any WebGL code",
            flags: 'gm',
          },
          {
            regex: ', and WebGL',
            flags: 'gm',
          },
        ],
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
        patterns: [
          {
            regex:
              '// Dynamically load debug tools\\s*const Studio = dynamic\\([\\s\\S]*?\\{ ssr: false \\}\\s*\\)\\s*',
            flags: 'gm',
          },
          {
            regex: '\\s*\\{studio && <Studio />\\}',
            flags: 'gm',
          },
        ],
      },
      {
        file: 'lib/dev/cmdo.tsx',
        patterns: [
          {
            regex: '\\s*<OrchestraToggle id="studio">⚙️</OrchestraToggle>',
            flags: 'gm',
          },
        ],
      },
    ],
  },
}

export const getIntegrationNames = () => Object.keys(INTEGRATION_BUNDLES)

export const getBundle = (name: string) => INTEGRATION_BUNDLES[name]

export const getDependenciesForIntegrations = (integrations: string[]) => {
  const deps = new Set<string>()
  const devDeps = new Set<string>()

  for (const name of integrations) {
    const bundle = INTEGRATION_BUNDLES[name]
    if (bundle) {
      for (const dep of bundle.dependencies) deps.add(dep)
      for (const dep of bundle.devDependencies) devDeps.add(dep)
    }
  }

  return { dependencies: [...deps], devDependencies: [...devDeps] }
}

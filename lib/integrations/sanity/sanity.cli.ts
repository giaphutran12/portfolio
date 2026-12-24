import { defineCliConfig } from 'sanity/cli'
import { dataset, projectId } from './env'

export default defineCliConfig({
  api: { projectId, dataset },
  project: {
    basePath: '/studio',
  },
  vite: {
    resolve: {
      alias: {
        '~': __dirname,
      },
    },
  },
})

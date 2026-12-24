import type { SchemaTypeDefinition } from 'sanity'
import { article } from './article'
import { example } from './example'
import { experience } from './experience'
import { link } from './link'
import { metadata } from './metadata'
import { navigation } from './navigation'
import { page } from './page'
import { project } from './project'
import { richText } from './richText'
import { siteConfig } from './site-config'

export {
  link,
  metadata,
  richText,
  article,
  example,
  page,
  navigation,
  project,
  experience,
  siteConfig,
}

export const schema: { types: SchemaTypeDefinition[] } = {
  types: [
    link,
    metadata,
    richText,

    page,
    article,
    example,
    project,
    experience,

    navigation,
    siteConfig,
  ],
}

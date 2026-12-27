import { defineCollection } from 'astro:content'
import { glob } from 'astro/loaders'
import { docsSchema } from '@astrojs/starlight/schema'

const docs = defineCollection({
  loader: glob({
    base: '.',
    pattern: [
      '**/*.md',
      '!node_modules/**',
      '!src/**',
      '!_templates/**',
      '!DOCS_GUIDE.md',
      '!hardening/index.md',
      '!**/hardening.md',
    ],
    generateId: ({ entry }) => {
      const id = entry.replace(/\.md$/, '').replace(/(^|\/)index$/, '')
      return id || 'index'
    },
  }),
  schema: docsSchema(),
})

export const collections = { docs }
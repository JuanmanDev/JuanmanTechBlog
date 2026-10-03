import { defineCollection, defineContentConfig, z } from '@nuxt/content'

export default defineContentConfig({
  collections: {
    // every markdown file (blog posts in both locales)
    content: defineCollection({
      source: '**/*.md',
      type: 'page',
      schema: z.object({
        title: z.string(),
        short: z.string(),
        tags: z.array(z.string()),
        image: z.string(),
        created: z.date(),
        updated: z.date(),
      }),
    }),
  },
})

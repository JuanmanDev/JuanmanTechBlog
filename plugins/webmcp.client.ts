/**
 * WebMCP (W3C Community Group draft, not a W3C Standard).
 * Registers read-only tools on document.modelContext, with navigator.modelContext
 * as the legacy fallback. Agents that do not speak WebMCP still get the page.
 * Sending a request stays on the contact form: it is not exposed here.
 */
interface ModelContext {
  registerTool: (tool: WebMcpTool, options?: { signal?: AbortSignal }) => Promise<unknown>
}

interface WebMcpTool {
  name: string
  title: string
  description: string
  inputSchema: Record<string, unknown>
  annotations?: { readOnlyHint?: boolean, untrustedContentHint?: boolean }
  execute: (input: Record<string, unknown>, ctx?: { signal?: AbortSignal }) => Promise<{ content: { type: 'text', text: string }[] }>
}

function modelContext(): ModelContext | undefined {
  const doc = document as Document & { modelContext?: ModelContext }
  const nav = navigator as Navigator & { modelContext?: ModelContext }
  return doc.modelContext ?? nav.modelContext
}

const text = (value: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value, null, 2) }] })

export default defineNuxtPlugin(() => {
  const controller = new AbortController()

  async function register() {
    const mc = modelContext()
    if (!mc?.registerTool) return

    const tools: WebMcpTool[] = [
      {
        name: 'search_site',
        title: 'Search this site',
        description: 'Search Juanma\'s projects, services and blog posts. Returns titles, short text and URLs.',
        inputSchema: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Words to search for' },
            locale: { type: 'string', enum: ['en', 'es'], description: 'Result language. Defaults to en.' },
          },
          required: ['query'],
        },
        annotations: { readOnlyHint: true, untrustedContentHint: true },
        async execute(input) {
          const query = String(input.query ?? '').trim()
          const locale = input.locale === 'es' ? 'es' : 'en'
          const results = await $fetch('/api/search', { query: { q: query, locale } })
          return text(results)
        },
      },
      {
        name: 'list_projects',
        title: 'List projects',
        description: 'List the portfolio projects with their live URL or repository, tags and year.',
        inputSchema: { type: 'object', properties: {} },
        annotations: { readOnlyHint: true },
        async execute() {
          const { projects } = await import('~/data/projects')
          return text(projects.filter(p => p.highlight !== false).map(p => ({
            title: p.title,
            subtitle: p.subtitle.en,
            url: p.path,
            repo: p.repo,
            tags: p.tags,
            year: p.year,
          })))
        },
      },
      {
        name: 'list_services',
        title: 'List services',
        description: 'List the services Juanma offers, with deliverables and a typical duration. To hire one, the person uses the contact page.',
        inputSchema: { type: 'object', properties: {} },
        annotations: { readOnlyHint: true },
        async execute() {
          const { services, siteConfig } = await import('~/data/projects')
          return text({
            contact: `${siteConfig.url}/contact`,
            services: services.map(s => ({
              title: s.title.en,
              description: s.description.en,
              deliverables: s.deliverables.en,
              duration: s.duration,
            })),
          })
        },
      },
      {
        name: 'get_contact',
        title: 'How to get in touch',
        description: 'Return the public contact page, email and LinkedIn. Does not send a message.',
        inputSchema: { type: 'object', properties: {} },
        annotations: { readOnlyHint: true },
        async execute() {
          const { siteConfig } = await import('~/data/projects')
          return text({
            name: 'Juan Manuel Bécares',
            page: `${siteConfig.url}/contact`,
            email: siteConfig.email,
            linkedin: siteConfig.linkedin,
            github: siteConfig.github,
          })
        },
      },
    ]

    await Promise.all(tools.map(tool => mc.registerTool(tool, { signal: controller.signal })))
  }

  register().catch(() => { /* the API is missing, or this browser rejected the tools */ })

  if (import.meta.hot) import.meta.hot.dispose(() => controller.abort())
})

/**
 * GET /api/search?q=<query>&locale=<en|es>
 * Lightweight local search over the site's content (projects, services,
 * blog posts). Tokenized scoring — no external AI service required.
 */
import { defineEventHandler, getQuery } from 'h3'
import { projects, services } from '~~/data/projects'

interface SearchDoc {
  type: 'project' | 'service' | 'blog' | 'contact' | 'page'
  id: string
  title: string
  subtitle: string
  content: string
  url: string
  tags: string[]
  locale: string
}

function buildStaticDocs(locale: string): SearchDoc[] {
  const docs: SearchDoc[] = []

  for (const p of projects) {
    for (const loc of ['en', 'es']) {
      docs.push({
        type: 'project',
        id: `${p.id}-${loc}`,
        title: p.title,
        subtitle: p.subtitle[loc] ?? p.subtitle.en,
        content: p.description[loc] ?? p.description.en,
        url: p.path,
        tags: p.tags,
        locale: loc,
      })
    }
  }

  for (const s of services) {
    for (const loc of ['en', 'es']) {
      docs.push({
        type: 'service',
        id: `${s.id}-${loc}`,
        title: s.title[loc] ?? s.title.en,
        subtitle: s.description[loc] ?? s.description.en,
        content: (s.deliverables[loc] ?? s.deliverables.en).join(', '),
        url: '/contact',
        tags: [s.id, 'service'],
        locale: loc,
      })
    }
  }

  docs.push({
    type: 'contact',
    id: 'contact-en',
    title: 'Contact & scheduling',
    subtitle: 'Schedule a call or request a job',
    content: 'You can schedule a free 30-minute intro call (Google Meet) or request a specific job like a web page, an MCP server or an automation. Email: JuanmaDeveloper+contactjuanmantech@outlook.com. LinkedIn also available.',
    url: '/contact',
    tags: ['contact', 'call', 'email', 'linkedin', 'schedule'],
    locale: 'en',
  })
  docs.push({
    type: 'contact',
    id: 'contact-es',
    title: 'Contacto y agenda',
    subtitle: 'Reserva una llamada o pide un trabajo',
    content: 'Puedes reservar una llamada gratuita de 30 minutos (Google Meet) o pedir un trabajo concreto: una web, un servidor MCP o una automatización. Email: JuanmaDeveloper+contactjuanmantech@outlook.com. También LinkedIn.',
    url: '/contact',
    tags: ['contacto', 'llamada', 'email', 'linkedin', 'agenda'],
    locale: 'es',
  })

  return docs.filter(d => !locale || d.locale === locale)
}

const STOPWORDS = new Set([
  'the', 'a', 'an', 'of', 'and', 'or', 'to', 'in', 'on', 'for', 'with', 'is', 'are', 'what', 'when', 'how', 'who', 'me', 'my', 'your', 'can', 'do', 'you', 'i',
  'el', 'la', 'los', 'las', 'de', 'y', 'o', 'en', 'un', 'una', 'para', 'con', 'es', 'son', 'qué', 'cuándo', 'cómo', 'quién', 'mi', 'tu', 'puedes', 'hacer', 'me',
])

function tokenize(input: string): string[] {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036F]/g, '')
    .split(/[^a-z0-9]+/)
    .filter(w => w.length > 1 && !STOPWORDS.has(w))
}

function score(doc: SearchDoc, tokens: string[]): number {
  const titleTokens = new Set(tokenize(doc.title))
  const subtitleTokens = new Set(tokenize(doc.subtitle))
  const contentTokens = new Set(tokenize(doc.content))
  const tagTokens = new Set(doc.tags.map(t => t.toLowerCase()))

  let total = 0
  for (const tok of tokens) {
    let s = 0
    if (titleTokens.has(tok)) s += 6
    if (tagTokens.has(tok)) s += 4
    if (subtitleTokens.has(tok)) s += 3
    if (contentTokens.has(tok)) s += 1
    if (s === 0) {
      // prefix match (e.g. "nux" -> "nuxt")
      for (const t of titleTokens) if (t.startsWith(tok)) s += 2
    }
    total += s
  }
  return total
}

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const q = typeof query.q === 'string' ? query.q : ''
  const locale = typeof query.locale === 'string' && ['en', 'es'].includes(query.locale) ? query.locale : ''

  const docs = buildStaticDocs(locale)

  if (!q.trim()) {
    return { results: [], hint: 'empty-query' }
  }

  const tokens = tokenize(q)
  if (tokens.length === 0) {
    return { results: [], hint: 'all-stopwords' }
  }

  const results = docs
    .map(doc => ({ doc, score: score(doc, tokens) }))
    .filter(r => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map(r => r.doc)

  return { results }
})

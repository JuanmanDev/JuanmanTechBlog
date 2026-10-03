/**
 * MCP server endpoint (HTTP JSON-RPC 2.0) — lets any MCP-capable client
 * (Claude, Cursor, opencode…) use this site as a tool:
 *   - search_site: full-text search over projects/services/contact
 *   - list_projects: portfolio with live links
 *   - list_services: services offered + deliverables
 *   - schedule_call: available slots
 *   - request_service: submit a job request
 *
 * Implements: initialize, tools/list, tools/call (MCP spec 2025-06-18).
 * Manifest at /.well-known/mcp.json (public/mcp.json, served at root).
 */
import { defineEventHandler, readBody, createError } from 'h3'
import { projects, services } from '~~/data/projects'

const PROTOCOL_VERSION = '2025-06-18'
const SERVER_INFO = { name: 'juanman-tech', version: '1.0.0' }

interface RpcRequest {
  jsonrpc?: string
  id?: string | number | null
  method?: string
  params?: Record<string, unknown>
}

const textContent = (text: string) => [{ type: 'text' as const, text }]

function listProjects() {
  return projects.map(p => ({
    id: p.id,
    title: p.title,
    subtitle: p.subtitle.en,
    url: p.path,
    repo: p.repo,
    tags: p.tags,
    year: p.year,
  }))
}

function listServices() {
  return services.map(s => ({
    id: s.id,
    title: s.title.en,
    description: s.description.en,
    deliverables: s.deliverables.en,
    duration: s.duration,
  }))
}

function nextWeekdays(count: number) {
  const days: string[] = []
  const cursor = new Date()
  while (days.length < count) {
    cursor.setDate(cursor.getDate() + 1)
    const dow = cursor.getDay()
    if (dow !== 0 && dow !== 6) days.push(cursor.toISOString().slice(0, 10))
  }
  return days
}

function callTool(name: string, args: Record<string, unknown>) {
  switch (name) {
    case 'search_site': {
      const q = String(args.query ?? '')
      if (!q.trim()) throw createError({ statusCode: -32602, statusMessage: 'query required' })
      // reuse the search endpoint's scoring logic via internal fetch
      const tokens = q.toLowerCase().split(/[^a-z0-9áéíóúñü]+/i).filter(w => w.length > 1)
      const results = projects
        .map(p => {
          const hay = `${p.title} ${p.subtitle.en} ${p.subtitle.es} ${p.description.en} ${p.tags.join(' ')}`.toLowerCase()
          let score = 0
          for (const tok of tokens) if (hay.includes(tok)) score++
          return { p, score }
        })
        .filter(r => r.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 5)
        .map(r => ({
          title: r.p.title,
          subtitle: r.p.subtitle.en,
          url: r.p.path,
          tags: r.p.tags,
        }))
      return textContent(JSON.stringify({ query: q, results }, null, 2))
    }
    case 'list_projects':
      return textContent(JSON.stringify(listProjects(), null, 2))
    case 'list_services':
      return textContent(JSON.stringify(listServices(), null, 2))
    case 'schedule_call': {
      const days = nextWeekdays(5)
      const slots = ['morning (09:00-13:00)', 'afternoon (13:00-18:00)', 'evening (18:00-21:00)']
      return textContent(JSON.stringify({
        days,
        slots,
        timezone: 'Europe/Madrid',
        duration_minutes: 30,
        booking_url: 'https://juanman.tech/contact',
      }, null, 2))
    }
    case 'request_service': {
      const kind = String(args.kind ?? 'service')
      const email = String(args.email ?? '')
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw createError({ statusCode: -32602, statusMessage: 'valid email required' })
      }
      // Fire-and-forget: reuse the public requests API
      $fetch('/api/requests', {
        method: 'POST',
        body: { kind, email, ...args },
      }).catch(() => { /* best-effort */ })
      return textContent(JSON.stringify({
        ok: true,
        message: 'Request received. Juanma will confirm by email within 48h.',
      }))
    }
    default:
      throw createError({ statusCode: -32602, statusMessage: `Unknown tool: ${name}` })
  }
}

const TOOLS = [
  {
    name: 'search_site',
    description: 'Full-text search across Juanman Tech portfolio: projects, services and contact info. Returns the best matches with links.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search terms, e.g. "mcp server" or "hotel web"' },
      },
      required: ['query'],
    },
  },
  {
    name: 'list_projects',
    description: 'List Juanma\'s portfolio projects with live URLs, GitHub repos, tags and years.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'list_services',
    description: 'List services Juanma offers (web pages, MCP servers, automations) with deliverables and typical durations.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'schedule_call',
    description: 'Get available days and time slots (Europe/Madrid) for a free 30-minute intro call, plus the booking URL.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'request_service',
    description: 'Submit a job request (e.g. "create a web page" or "create an MCP server"). Requires an email; Juanma replies within 48h.',
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['service', 'call'], description: 'call = schedule a call, service = request a job' },
        email: { type: 'string', description: 'Contact email for the reply' },
        serviceId: { type: 'string', enum: services.map(s => s.id), description: 'web-app, mcp-server or automation' },
        details: { type: 'string', description: 'Project description' },
        timeline: { type: 'string', enum: ['flexible', 'weeks', 'urgent'] },
      },
      required: ['email'],
    },
  },
]

export default defineEventHandler(async (event) => {
  let body: RpcRequest | RpcRequest[]
  try {
    body = await readBody(event)
  }
  catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid JSON-RPC body' })
  }

  const requests: RpcRequest[] = Array.isArray(body) ? body : [body]

  setResponseHeaders(event, {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'MCP-Protocol-Version': PROTOCOL_VERSION,
  })
  if (event.method === 'OPTIONS') return ''

  const responses = []
  for (const req of requests) {
    if (req.jsonrpc && req.jsonrpc !== '2.0') {
      responses.push({ jsonrpc: '2.0', id: req.id ?? null, error: { code: -32600, message: 'Invalid Request' } })
      continue
    }

    switch (req.method) {
      case 'initialize':
        responses.push({
          jsonrpc: '2.0',
          id: req.id,
          result: {
            protocolVersion: PROTOCOL_VERSION,
            capabilities: { tools: { listChanged: false } },
            serverInfo: SERVER_INFO,
          },
        })
        break

      case 'notifications/initialized':
        // notification: no response
        break

      case 'ping':
        responses.push({ jsonrpc: '2.0', id: req.id, result: {} })
        break

      case 'tools/list':
        responses.push({ jsonrpc: '2.0', id: req.id, result: { tools: TOOLS } })
        break

      case 'tools/call': {
        const params = req.params as { name?: string, arguments?: Record<string, unknown> } | undefined
        const name = String(params?.name ?? '')
        const args = (params?.arguments ?? {}) as Record<string, unknown>
        try {
          const content = callTool(name, args)
          responses.push({ jsonrpc: '2.0', id: req.id, result: { content } })
        }
        catch (err: unknown) {
          const e = err as { statusMessage?: string, message?: string }
          responses.push({
            jsonrpc: '2.0',
            id: req.id,
            result: {
              content: textContent(`Tool error: ${e?.statusMessage ?? e?.message ?? 'unknown'}`),
              isError: true,
            },
          })
        }
        break
      }

      case 'resources/list':
        responses.push({ jsonrpc: '2.0', id: req.id, result: { resources: [] } })
        break

      case 'prompts/list':
        responses.push({ jsonrpc: '2.0', id: req.id, result: { prompts: [] } })
        break

      default:
        if (!req.method?.startsWith('notifications/')) {
          responses.push({ jsonrpc: '2.0', id: req.id ?? null, error: { code: -32601, message: `Method not found: ${req.method}` } })
        }
    }
  }

  return Array.isArray(body) ? responses : responses[0]
})

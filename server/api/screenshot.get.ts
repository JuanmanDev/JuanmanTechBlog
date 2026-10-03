/**
 * GET /api/screenshot?url=<target>
 * Proxies and caches live website screenshots so project cards can show
 * real captures instead of (only) static images.
 *
 * Uses a public, no-key screenshot service. Swap `PROVIDER` with any
 * self-hosted renderer (e.g. your own Playwright container) in production.
 */
import { defineEventHandler, getQuery, createError, setResponseHeaders } from 'h3'

const PROVIDER = (import.meta as { env?: Record<string, string> }).env?.NUXT_SCREENSHOT_PROVIDER
  || 'https://image.thum.io/get/width/1280/crop/800/'

/** in-memory cache: url -> base64 png served as data */
const cache = new Map<string, { body: ArrayBuffer, type: string, at: number }>()
const TTL = 1000 * 60 * 60 * 24 // 24h

const MAX_URL_BYTES = 2048

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const target = typeof query.url === 'string' ? query.url : ''

  if (!target || target.length > MAX_URL_BYTES) {
    throw createError({ statusCode: 400, statusMessage: 'Missing or oversized `url` query param' })
  }

  // Only allow http(s) URLs to prevent SSRF against internal hosts
  let parsed: URL
  try {
    parsed = new URL(target)
  }
  catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid url' })
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw createError({ statusCode: 400, statusMessage: 'Only http(s) URLs allowed' })
  }
  if (/(^|\.)(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(parsed.hostname) || parsed.hostname === '[::1]') {
    throw createError({ statusCode: 400, statusMessage: 'Internal hosts not allowed' })
  }

  const key = parsed.toString()
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < TTL) {
    setResponseHeaders(event, {
      'Content-Type': hit.type,
      'Cache-Control': 'public, max-age=86400, immutable',
      'X-Screenshot-Cache': 'hit',
    })
    return hit.body
  }

  try {
    const res = await fetch(PROVIDER + encodeURIComponent(key), {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; JuanmanTechBot/1.0)' },
      redirect: 'follow',
    })
    if (!res.ok) {
      throw new Error(`provider responded ${res.status}`)
    }
    const type = res.headers.get('content-type') || 'image/png'
    if (!type.startsWith('image/')) {
      throw new Error(`provider returned ${type}`)
    }
    const body = await res.arrayBuffer()

    cache.set(key, { body, type, at: Date.now() })

    setResponseHeaders(event, {
      'Content-Type': type,
      'Cache-Control': 'public, max-age=86400, immutable',
      'X-Screenshot-Cache': 'miss',
    })
    return body
  }
  catch (error) {
    // Serve a transparent 1x1 so the client <img> error handler can fall back
    setResponseHeaders(event, { 'Cache-Control': 'no-store' })
    setResponseStatus(event, 502)
    return { error: 'screenshot_failed', detail: String(error) }
  }
})

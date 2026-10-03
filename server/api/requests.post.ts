/**
 * POST /api/requests
 * Receives scheduling requests (call slots) and service requests (jobs).
 * Stores them in an SQLite-backed table (falls back to a JSON file in
 * `.data/` when better-sqlite3 is unavailable) and optionally notifies
 * via a webhook. Also hands back a prefilled mailto link so the user
 * can double-send via their own email client.
 */
import { defineEventHandler, readBody, createError } from 'h3'
import { promises as fs } from 'node:fs'
import path from 'node:path'

interface RequestPayload {
  kind: 'call' | 'service'
  name?: string
  email?: string
  topic?: string
  date?: string // ISO
  slot?: string // 'morning' | 'afternoon' | 'evening'
  serviceId?: string
  budget?: string
  timeline?: string
  details?: string
  locale?: string
}

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/g

function sanitize<T extends string | undefined>(v: unknown, max = 500): T {
  if (typeof v !== 'string') return undefined as T
  return v.replace(CONTROL_CHARS, '').slice(0, max) as T
}

const isEmail = (v: unknown) => typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)

const dataDir = path.resolve('.data')
const jsonPath = path.join(dataDir, 'requests.json')

async function appendJson(record: object) {
  await fs.mkdir(dataDir, { recursive: true })
  let existing: object[] = []
  try {
    existing = JSON.parse(await fs.readFile(jsonPath, 'utf-8'))
  }
  catch { /* first write */ }
  existing.push({ ...record, _at: new Date().toISOString() })
  await fs.writeFile(jsonPath, JSON.stringify(existing, null, 2), 'utf-8')
}

async function storeInDb(record: RequestPayload) {
  try {
    // better-sqlite3 is CommonJS: the class is the default export
    const { default: Database } = await import('better-sqlite3')
    const db = new Database(path.join(dataDir, 'requests.db'))
    db.exec(`CREATE TABLE IF NOT EXISTS requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      kind TEXT NOT NULL,
      name TEXT, email TEXT, topic TEXT, date TEXT, slot TEXT,
      serviceId TEXT, budget TEXT, timeline TEXT, details TEXT, locale TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )`)
    db.prepare(`INSERT INTO requests
      (kind, name, email, topic, date, slot, serviceId, budget, timeline, details, locale)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(
        record.kind,
        record.name ?? null,
        record.email ?? null,
        record.topic ?? null,
        record.date ?? null,
        record.slot ?? null,
        record.serviceId ?? null,
        record.budget ?? null,
        record.timeline ?? null,
        record.details ?? null,
        record.locale ?? null,
      )
    db.close()
    return true
  }
  catch {
    return false
  }
}

function buildWebhookBody(record: RequestPayload) {
  const lines = [
    `**${record.kind === 'call' ? 'Call scheduling request' : 'Service request'}**`,
    record.name && `Name: ${record.name}`,
    record.email && `Email: ${record.email}`,
    record.topic && `Topic: ${record.topic}`,
    record.date && `Date: ${record.date}`,
    record.slot && `Slot: ${record.slot}`,
    record.serviceId && `Service: ${record.serviceId}`,
    record.budget && `Budget: ${record.budget}`,
    record.timeline && `Timeline: ${record.timeline}`,
    record.details && `Details: ${record.details}`,
  ].filter(Boolean)
  return { text: lines.join('\n') }
}

export default defineEventHandler(async (event) => {
  let body: RequestPayload
  try {
    body = await readBody(event)
  }
  catch {
    throw createError({ statusCode: 400, statusMessage: 'Invalid JSON body' })
  }

  const kind = body?.kind
  if (kind !== 'call' && kind !== 'service') {
    throw createError({ statusCode: 400, statusMessage: 'kind must be "call" or "service"' })
  }
  if (!isEmail(body.email)) {
    throw createError({ statusCode: 400, statusMessage: 'A valid email is required' })
  }

  const record: RequestPayload = {
    kind,
    name: sanitize(body.name, 120),
    email: sanitize(body.email, 254)!,
    topic: sanitize(body.topic, 200),
    date: sanitize(body.date, 40),
    slot: sanitize(body.slot, 20),
    serviceId: sanitize(body.serviceId, 60),
    budget: sanitize(body.budget, 60),
    timeline: sanitize(body.timeline, 40),
    details: sanitize(body.details, 4000),
    locale: sanitize(body.locale, 8),
  }

  // Persist (db preferred, json fallback)
  let stored: 'db' | 'json' | false = (await storeInDb(record)) ? 'db' : false
  if (!stored) {
    try {
      await appendJson(record)
      stored = 'json'
    }
    catch {
      // read-only filesystems (serverless hosts): the webhook below is the only channel
    }
  }

  // Optional webhook notification (Discord/Slack-style)
  const webhook = process.env.REQUESTS_WEBHOOK_URL
  let notified = false
  if (webhook) {
    try {
      await $fetch(webhook, { method: 'POST', body: buildWebhookBody(record) })
      notified = true
    }
    catch { /* non-fatal */ }
  }

  // never report success for a request that went nowhere: the form then offers email instead
  if (!stored && !notified) {
    console.error('[requests] could not store or forward a request', { kind: record.kind })
    throw createError({ statusCode: 503, statusMessage: 'Your request could not be saved right now. Please send it by email.' })
  }

  setResponseStatus(event, 201)
  return { ok: true, stored, notified }
})

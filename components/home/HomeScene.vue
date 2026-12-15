<script setup lang="ts">
/**
 * Fixed full-screen 3D backdrop for the home page.
 * Watches which page section sits in the middle of the viewport
 * (`[data-scene]` elements) and asks the scene to regroup into that
 * section's formation, anchored to the section's `[data-scene-anchor]`.
 */
import { projects } from '~/data/projects'
import { glyphs } from '~/components/projects/glyphs'
import { techIcons } from './techIcons'
import { createHomeScene, type HomeSceneApi, type SceneAnchor } from './homeScene'
import { bookFormation, contributionGraph, glyphFormation, heptaRing, logoFormation, rasterLogo, waveField, type Formation, type LogoRaster } from './formations'

const props = defineProps<{ isSpinning?: boolean }>()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const ready = ref(false)
let api: HomeSceneApi | null = null
let cleanup: (() => void) | null = null

watch(() => props.isSpinning, (v) => {
  if (v) api?.burst()
})

/** official project marks (public/logos/marks), drawn with particles in their own colours */
const MARKS = ['hotelier-tools', 'amule-nuxt', 'orca-web', 'opencode-web', 'markshield', 'hostal-sol-zamora', 'bus-salamanca-web', 'bus-salamanca-alexa', '720degiro']
/** thin line-art marks get their strokes thickened a little before sampling */
const GROW: Record<string, number> = { 'hostal-sol-zamora': 3, 'bus-salamanca-web': 1, 'opencode-web': 1 }
const MARK_PX = 256

/** fetch an SVG mark and draw it centred on a square canvas, sized from its viewBox */
async function loadMark(url: string): Promise<HTMLCanvasElement | null> {
  try {
    const res = await fetch(url)
    if (!res.ok) return null
    let svg = await res.text()
    const vb = /viewBox="([^"]+)"/.exec(svg)?.[1]?.trim().split(/[\s,]+/).map(Number)
    let w = MARK_PX
    let h = MARK_PX
    if (vb && vb[2] && vb[3]) {
      if (vb[2] > vb[3]) h = Math.round((MARK_PX * vb[3]) / vb[2])
      else w = Math.round((MARK_PX * vb[2]) / vb[3])
    }
    // an explicit pixel size makes every browser rasterise the vector sharply
    svg = svg.replace(/<svg\b([^>]*)>/, (_m, attrs: string) => `<svg${attrs.replace(/\s(?:width|height)="[^"]*"/g, '')} width="${w}" height="${h}">`)
    const src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
    try {
      const img = new Image()
      img.src = src
      await img.decode()
      const c = document.createElement('canvas')
      c.width = c.height = MARK_PX
      c.getContext('2d', { willReadFrequently: true })?.drawImage(img, (MARK_PX - w) / 2, (MARK_PX - h) / 2, w, h)
      return c
    }
    finally {
      URL.revokeObjectURL(src)
    }
  }
  catch {
    return null
  }
}

/** brand badges on the outer ring: everything in the hero, only what's related elsewhere */
const ALL_TECH = ['vue', 'nuxt', 'typescript', 'javascript', 'tailwind', 'node', 'python', 'docker', 'mcp', 'homeassistant', 'githubactions', 'vercel', 'oracle', 'traefik', 'n8n', 'proxmox', 'threejs', 'pwa']
const TECH: Record<string, string[]> = {
  'hero': ALL_TECH,
  'end': ALL_TECH,
  'live': ['vercel', 'oracle', 'githubpages', 'docker', 'traefik', 'umami', 'lighthouse'],
  'github': ['github', 'githubactions', 'docker', 'typescript', 'python', 'vue'],
  'chat': ['nuxt', 'mcp', 'markdown', 'typescript'],
  'blog': ['markdown', 'nuxt', 'homeassistant', 'esphome', 'n8n', 'docker', 'oracle', 'proxmox'],
  'svc:web': ['vue', 'nuxt', 'typescript', 'tailwind', 'vercel', 'lighthouse'],
  'svc:mcp': ['mcp', 'typescript', 'python', 'node', 'docker'],
  'svc:auto': ['python', 'homeassistant', 'n8n', 'esphome', 'docker', 'proxmox'],
  'project:hotelier-tools': ['nuxt', 'vue', 'tailwind', 'sqlite', 'tampermonkey', 'vercel'],
  'project:amule-nuxt': ['nuxt', 'vue', 'typescript', 'mcp', 'pwa', 'docker', 'githubpages', 'githubactions'],
  'project:orca-web': ['nuxt', 'vue', 'typescript', 'tailwind', 'docker', 'githubactions'],
  'project:opencode-web': ['nuxt', 'vue', 'typescript', 'tailwind', 'docker', 'traefik', 'mcp'],
  'project:markshield': ['nuxt', 'vue', 'tailwind', 'vercel'],
  'project:hostal-sol-zamora': ['nuxt', 'tailwind', 'lighthouse', 'docker', 'traefik', 'oracle', 'umami'],
  'project:bus-salamanca-web': ['nuxt', 'vue', 'pwa', 'umami', 'docker', 'oracle'],
  'project:bus-salamanca-alexa': ['alexa', 'typescript', 'node', 'sqlite', 'mcp', 'awslambda', 'oracle'],
  'project:720degiro': ['vue', 'javascript', 'vercel'],
}
/** the ring is biggest around the hero heptagon */
function ringLayout(key: string, formation = 0) {
  if (key === 'hero') return { radius: 1.56, size: 0.35 }
  if (key === 'end') return { radius: 1.22, size: 0.16 }
  // projects: the usual orbit, pulled in once the stage fills a wide left band
  // so the badges stay off the cards
  if (key.startsWith('project:')) {
    return formation > 420
      ? { radius: 1, size: 0.2, squash: 0.74 }
      : { radius: 1.24, size: 0.27, squash: 0.74 }
  }
  return { radius: 1.4, size: 0.26 }
}

function lighten(hex: string, k: number) {
  const n = Number.parseInt(hex, 16)
  const mix = (c: number) => Math.round(c + (255 - c) * k)
  return ((mix(n >> 16) << 16) | (mix((n >> 8) & 255) << 8) | mix(n & 255)).toString(16).padStart(6, '0')
}

onMounted(() => {
  const canvas = canvasRef.value
  if (!canvas) return
  try {
    const probe = document.createElement('canvas')
    if (!probe.getContext('webgl2') && !probe.getContext('webgl')) return
  }
  catch {
    return
  }
  const mobile = window.innerWidth < 768
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const isDark = () => document.documentElement.classList.contains('dark')
  // more particles = finer logos; weaker devices get fewer
  const cores = navigator.hardwareConcurrency || 4
  const N = mobile ? 1100 : cores <= 4 ? 1800 : 2600
  api = createHomeScene(canvas, { count: N, reducedMotion: reduced, dark: isDark(), mobile, tech: techIcons })

  // ---------- formations ----------
  const logos = new Map<string, LogoRaster>()
  const G = glyphs as Record<string, string[]>
  const cube = G.cube ?? []
  const forms = new Map<string, Formation>()
  const lazy = (key: string, make: () => Formation) => {
    let f = forms.get(key)
    if (!f) {
      f = make()
      forms.set(key, f)
    }
    return f
  }
  const glyph = (key: string, paths: string[] | undefined, color: string, backdrop?: number) =>
    lazy(key, () => glyphFormation(N, key, paths ?? cube, { color, accent: lighten(color, 0.55), spark: 'ffffff', backdrop }))
  const build = (key: string): Formation => {
    if (key === 'hero') return lazy(key, () => heptaRing(N))
    if (key === 'end') return lazy(key, () => heptaRing(N, 'end', { radius: 1.06, calm: true }))
    if (key === 'live') return lazy(key, () => waveField(N))
    if (key === 'github') return lazy(key, () => contributionGraph(N))
    if (key === 'chat') return lazy(key, () => glyphFormation(N, 'chat', G.chatBubble ?? cube, { color: '14b8a6', accent: '818cf8', spark: 'ffffff', backdrop: 1.3 }))
    if (key === 'blog') return lazy(key, () => bookFormation(N, 'blog', G.bookOpen ?? cube))
    // services: one large symbol at a time, the cloud regroups between them
    if (key === 'svc:web') return glyph(key, G.window, '6366f1', 1.3)
    if (key === 'svc:mcp') return glyph(key, G.puzzlePiece, '10b981', 1.3)
    if (key === 'svc:auto') return glyph(key, G.bolt, 'f59e0b', 1.3)
    if (key.startsWith('project:')) {
      const id = key.slice(8)
      const p = projects.find(x => x.id === id)
      const color = p?.color ?? '6366f1'
      const logo = logos.get(id)
      // projects hide the glass heptagon (it stays in the scene) so the logo and its ring lead
      if (logo) return lazy(key, () => logoFormation(N, key, logo, { color, accent: lighten(color, 0.55), backdropOpacity: 0 }))
      // until the official mark has loaded (or if it can't), the icon glyph stands in
      return lazy(`${key}~glyph`, () => glyphFormation(N, `${key}~glyph`, G[p?.glyph ?? 'cube'] ?? cube, { color, accent: lighten(color, 0.55), spark: 'ffffff', backdropOpacity: 0 }))
    }
    return build('hero')
  }
  /** sections that cycle through several shapes while they stay on screen */
  const cycles: Record<string, string[]> = { services: ['svc:web', 'svc:mcp', 'svc:auto'] }

  // ---------- which section is on screen ----------
  const viewportAnchor = (k: number) => (): SceneAnchor => ({ x: window.innerWidth / 2, y: window.innerHeight / 2, size: Math.min(window.innerWidth, window.innerHeight) * k })
  const elementAnchor = (el: HTMLElement, section: HTMLElement, k: number) => (): SceneAnchor => {
    const r = el.getBoundingClientRect()
    const s = section.getBoundingClientRect()
    const vh = window.innerHeight
    return {
      x: r.left + r.width / 2,
      y: r.top + r.height / 2,
      size: Math.max(120, Math.min(r.width, r.height) * k),
      progress: Math.max(-1, Math.min(1, (s.top + s.height / 2 - vh / 2) / vh)),
    }
  }

  /** a stage can be hidden by the layout (display: none on some breakpoints) */
  const shown = (el: HTMLElement | null): el is HTMLElement => !!el && el.offsetWidth > 0 && el.offsetHeight > 0

  let activeKey = ''
  let cycleIdx = 0
  let cycleTimer: ReturnType<typeof setInterval> | null = null
  let activeAnchor: () => SceneAnchor = viewportAnchor(0.9)

  function show(key: string, anchor: () => SceneAnchor) {
    activeAnchor = anchor
    const list = cycles[key]
    if (key !== activeKey) {
      activeKey = key
      cycleIdx = 0
      if (cycleTimer) clearInterval(cycleTimer)
      cycleTimer = null
      if (list && !reduced) {
        cycleTimer = setInterval(() => {
          if (document.hidden) return
          cycleIdx = (cycleIdx + 1) % list.length
          api?.setFormation(build(list[cycleIdx]!), activeAnchor)
          api?.setTech(TECH[list[cycleIdx]!] ?? [], ringLayout(list[cycleIdx]!, activeAnchor().size))
        }, 3600)
      }
      const shape = list ? list[cycleIdx]! : key
      api?.setTech(TECH[shape] ?? [], ringLayout(shape, anchor().size))
    }
    // same key → only the anchor is refreshed (layout may have moved)
    api?.setFormation(build(list ? list[cycleIdx]! : key), anchor)
  }

  function pick() {
    if (!api) return
    const mid = window.innerHeight * 0.5
    const midX = window.innerWidth * 0.5
    let key = ''
    let anchor: () => SceneAnchor = viewportAnchor(0.9)
    let best = Number.POSITIVE_INFINITY
    for (const el of document.querySelectorAll<HTMLElement>('[data-scene]')) {
      const r = el.getBoundingClientRect()
      if (r.top > mid || r.bottom < mid) continue
      // side by side (a horizontal track): the one nearest the centre line wins; ties → the later one
      const dx = r.left > midX ? r.left - midX : r.right < midX ? midX - r.right : 0
      if (dx > best) continue
      best = dx
      const scene = el.dataset.scene!
      key = scene === 'project' ? `project:${el.dataset.sceneId}` : scene
      const a = el.querySelector<HTMLElement>('[data-scene-anchor]')
      const k = scene === 'hero' ? 0.8 : scene === 'project' ? 0.9 : scene === 'end' ? 0.78 : 0.85
      anchor = shown(a) ? elementAnchor(a, el, k) : viewportAnchor(mobile ? 0.95 : 0.85)
    }
    if (!key) return // between sections: keep the current shape
    show(key, anchor)
  }

  let ticking = false
  const onScroll = () => {
    if (ticking) return
    ticking = true
    requestAnimationFrame(() => {
      ticking = false
      pick()
    })
  }
  const onPointer = (e: PointerEvent) => api?.pointer(e.clientX, e.clientY, e.pointerType === 'mouse')
  const onLeave = () => api?.pointer(0, 0, false)
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', onScroll)
  window.addEventListener('pointermove', onPointer, { passive: true })
  document.addEventListener('pointerleave', onLeave)
  const themeObserver = new MutationObserver(() => api?.setDark(isDark()))
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  // official marks load in the background; swap one in if its chapter is already on screen
  for (const id of MARKS) {
    loadMark(`/logos/marks/${id}.svg`).then((canvas) => {
      const r = canvas && rasterLogo(canvas, GROW[id] ?? 0)
      if (!r || !api) return
      logos.set(id, r)
      if (activeKey === `project:${id}`) api.setFormation(build(activeKey), activeAnchor)
    })
  }

  // the page layout settles after hydration; pick again a few times
  pick()
  const timers = [150, 600, 1500].map(ms => setTimeout(pick, ms))
  ready.value = true

  cleanup = () => {
    timers.forEach(clearTimeout)
    if (cycleTimer) clearInterval(cycleTimer)
    window.removeEventListener('scroll', onScroll)
    window.removeEventListener('resize', onScroll)
    window.removeEventListener('pointermove', onPointer)
    document.removeEventListener('pointerleave', onLeave)
    themeObserver.disconnect()
    api?.dispose()
    api = null
  }
})

onBeforeUnmount(() => {
  cleanup?.()
  cleanup = null
})
</script>

<template>
  <canvas
    ref="canvasRef"
    class="h-full w-full transition-opacity duration-1000"
    :class="ready ? 'opacity-100' : 'opacity-0'"
    aria-hidden="true"
  />
</template>

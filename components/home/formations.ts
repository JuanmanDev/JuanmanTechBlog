/**
 * Formation library for the home scene.
 *
 * A formation tells every particle where to be (in a unit space ≈ [-1, 1]),
 * what colour and size to have, and whether it is a ball (0) or a heptagonal
 * tile (1). The engine springs particles toward these targets, so switching
 * formation makes the whole cloud fly apart and regroup into the new shape.
 */
import * as THREE from 'three'

export interface Formation {
  key: string
  /** local target positions (unit space), N×3 */
  pos: Float32Array
  /** linear RGB, N×3 */
  col: Float32Array
  /** relative particle size (0 = hidden in reserve) */
  scale: Float32Array
  /** 0 = ball … 1 = heptagonal tile */
  poly: Float32Array
  /** vertical stretch for tiles (bars), 1 = none */
  stretch: Float32Array
  /** per-particle orbit speed around the formation's axis (rad/s, 0 = none) */
  orbit: Float32Array
  /** whole-formation motion (rad/s around the orbit axis) */
  spin: number
  /** axis the halo orbits and the formation spins around */
  orbitAxis?: 'y' | 'z'
  /** fixed pitch (rad) so flat layouts (graphs, fields) are seen from above */
  tilt?: number
  /** optional per-particle live offset (waves, bars…) */
  animate?: (t: number, i: number, out: THREE.Vector3) => number | undefined
  /** heptagon backdrop placement for this formation */
  hepta: { x: number, y: number, z: number, scale: number, opacity: number }
}

type RGB = [number, number, number]

/** particle radius as a fraction of the formation radius, at the reference count */
export const PARTICLE_BASE = 0.028
const REF_COUNT = 1250
/** more particles → each one smaller, so a shape keeps its coverage but gains detail */
export function densityScale(n: number) {
  return Math.sqrt(REF_COUNT / n)
}
/** spin of the glass heptagon (rad/s); the hero ring turns with it so the corners line up */
export const HEPTA_SPIN = 0.1

export function rng(seed: number) {
  let s = seed % 2147483647
  if (s <= 0) s += 2147483646
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

const tmpC = new THREE.Color()
export function hexRgb(hex: string): RGB {
  tmpC.set(hex.startsWith('#') ? hex : '#' + hex)
  return [tmpC.r, tmpC.g, tmpC.b]
}

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

/** sample a multi-stop gradient at t ∈ [0, 1] */
function gradient(stops: RGB[], t: number): RGB {
  const u = Math.min(0.9999, Math.max(0, t)) * (stops.length - 1)
  const i = Math.floor(u)
  return mixRgb(stops[i]!, stops[i + 1] ?? stops[i]!, u - i)
}

function alloc(n: number) {
  return {
    pos: new Float32Array(n * 3),
    col: new Float32Array(n * 3),
    scale: new Float32Array(n),
    poly: new Float32Array(n),
    stretch: new Float32Array(n).fill(1),
    orbit: new Float32Array(n),
  }
}

function put(f: ReturnType<typeof alloc>, i: number, x: number, y: number, z: number, c: RGB, s: number, poly = 0) {
  f.pos[i * 3] = x
  f.pos[i * 3 + 1] = y
  f.pos[i * 3 + 2] = z
  f.col[i * 3] = c[0]
  f.col[i * 3 + 1] = c[1]
  f.col[i * 3 + 2] = c[2]
  f.scale[i] = s
  f.poly[i] = poly
}

/** reserve particles: hidden, parked near the centre (they fly in when needed) */
function reserve(f: ReturnType<typeof alloc>, from: number, n: number, r: () => number, c: RGB) {
  for (let i = from; i < n; i++) put(f, i, (r() - 0.5) * 0.4, (r() - 0.5) * 0.4, -0.6 - r() * 0.4, c, 0)
}

const HEPTA = 7
/** point on a heptagon outline, t ∈ [0,1) along the perimeter */
function heptaPoint(t: number, radius: number, rot = Math.PI / 2): [number, number] {
  const u = ((t % 1) + 1) % 1 * HEPTA
  const k = Math.floor(u)
  const f = u - k
  const a0 = rot + (k / HEPTA) * Math.PI * 2
  const a1 = rot + ((k + 1) / HEPTA) * Math.PI * 2
  const x = Math.cos(a0) * radius * (1 - f) + Math.cos(a1) * radius * f
  const y = Math.sin(a0) * radius * (1 - f) + Math.sin(a1) * radius * f
  return [x, y]
}

export const DAWN: RGB[] = ['4f46e5', '8b5cf6', 'ec4899', 'f59e0b', '4f46e5'].map(hexRgb)

/**
 * Hero: the heptagon ring. Balls trace the outline just outside the glass
 * heptagon, bigger tiles mark the seven corners, and a halo orbits around.
 */
export function heptaRing(n: number, key = 'hero', opts: { radius?: number, calm?: boolean } = {}): Formation {
  const f = alloc(n)
  const r = rng(7)
  const R = opts.radius ?? 1.12
  const ringN = Math.floor(n * 0.56)
  const haloN = Math.floor(n * (opts.calm ? 0.12 : 0.34))
  // the seven corner tiles keep their size however dense the cloud is
  const corner = 2.6 / densityScale(n)
  let i = 0
  for (; i < HEPTA; i++) {
    const [x, y] = heptaPoint(i / HEPTA, R)
    put(f, i, x, y, 0.05, gradient(DAWN, i / HEPTA), corner, 1)
  }
  for (; i < ringN; i++) {
    const t = r()
    const lane = r()
    const rr = R + (lane - 0.5) * 0.14 + (lane > 0.85 ? 0.12 : 0)
    const [x, y] = heptaPoint(t, rr)
    put(f, i, x, y, (r() - 0.5) * 0.18, gradient(DAWN, t), 0.55 + r() * 0.75, r() < 0.12 ? 1 : 0)
  }
  for (; i < ringN + haloN; i++) {
    const a = r() * Math.PI * 2
    const rr = R * (1.25 + r() * 0.55)
    const c = gradient(DAWN, a / (Math.PI * 2))
    put(f, i, Math.cos(a) * rr, Math.sin(a) * rr * 0.92, (r() - 0.5) * 0.9, mixRgb(c, [1, 1, 1], 0.25), 0.25 + r() * 0.45, 0)
    f.orbit[i] = (0.08 + r() * 0.16) * (r() < 0.5 ? 1 : -1)
  }
  reserve(f, i, n, r, DAWN[0]!)
  return {
    key, ...f, spin: HEPTA_SPIN, orbitAxis: 'z',
    hepta: { x: 0, y: 0, z: 0, scale: 1, opacity: 1 },
  }
}

/** raster resolution for symbols: higher = finer detail for the denser cloud */
const RASTER = 256

/** a point of a rasterised symbol, in unit space (u right, v down) with its sRGB colour */
interface Px { u: number, v: number, r: number, g: number, b: number }

interface Samples { fill: Px[], edge: Px[] }

/**
 * Turn RGBA pixels into fill + edge point lists. The symbol is re-centred and
 * scaled so its bounding box fits the unit square (aspect kept). Edges are
 * where the shape ends *or* where the colour changes, so the inner details of
 * multi-colour logos get outlined too. `grow` dilates thin strokes (px).
 */
function samplePixels(data: Uint8ClampedArray, size: number, grow = 0): Samples {
  const N = size * size
  const on = new Uint8Array(N)
  const rgb = new Uint8ClampedArray(N * 3)
  for (let p = 0; p < N; p++) {
    if (data[p * 4 + 3]! > 90) {
      on[p] = 1
      rgb[p * 3] = data[p * 4]!
      rgb[p * 3 + 1] = data[p * 4 + 1]!
      rgb[p * 3 + 2] = data[p * 4 + 2]!
    }
  }
  // dilation: an empty pixel next to a filled one takes its colour
  for (let pass = 0; pass < grow; pass++) {
    const prev = on.slice()
    for (let y = 1; y < size - 1; y++) {
      for (let x = 1; x < size - 1; x++) {
        const p = y * size + x
        if (prev[p]) continue
        const q = prev[p - 1] ? p - 1 : prev[p + 1] ? p + 1 : prev[p - size] ? p - size : prev[p + size] ? p + size : -1
        if (q < 0) continue
        on[p] = 1
        rgb[p * 3] = rgb[q * 3]!
        rgb[p * 3 + 1] = rgb[q * 3 + 1]!
        rgb[p * 3 + 2] = rgb[q * 3 + 2]!
      }
    }
  }
  let x0 = size
  let y0 = size
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!on[y * size + x]) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  const fill: Px[] = []
  const edge: Px[] = []
  if (x1 < 0) return { fill, edge }
  const span = Math.max(x1 - x0 + 1, y1 - y0 + 1)
  const cx = (x0 + x1 + 1) / 2
  const cy = (y0 + y1 + 1) / 2
  const d = Math.max(2, Math.round(size / 75))
  const at = (x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size && on[y * size + x] === 1
  const differs = (p: number, q: number) =>
    Math.abs(rgb[p * 3]! - rgb[q * 3]!) + Math.abs(rgb[p * 3 + 1]! - rgb[q * 3 + 1]!) + Math.abs(rgb[p * 3 + 2]! - rgb[q * 3 + 2]!) > 110
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const p = y * size + x
      if (!on[p]) continue
      let isEdge = !at(x - d, y) || !at(x + d, y) || !at(x, y - d) || !at(x, y + d)
      if (!isEdge) isEdge = differs(p, p - d) || differs(p, p + d) || differs(p, p - d * size) || differs(p, p + d * size)
      const px: Px = { u: 0.5 + (x + 0.5 - cx) / span, v: 0.5 + (y + 0.5 - cy) / span, r: rgb[p * 3]!, g: rgb[p * 3 + 1]!, b: rgb[p * 3 + 2]! }
      ;(isEdge ? edge : fill).push(px)
    }
  }
  if (!fill.length && edge.length) fill.push(...edge)
  return { fill, edge }
}

/** rasterise SVG path data (24×24 viewBox) */
function rasterGlyph(paths: string[]): Samples {
  const c = document.createElement('canvas')
  c.width = c.height = RASTER
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'
  g.save()
  g.scale(RASTER / 24, RASTER / 24)
  for (const d of paths) g.fill(new Path2D(d), 'evenodd')
  g.restore()
  return samplePixels(g.getImageData(0, 0, RASTER, RASTER).data, RASTER)
}

/** a logo drawn on a square canvas → samples carrying its real colours */
export interface LogoRaster { samples: Samples }
export function rasterLogo(canvas: HTMLCanvasElement, grow = 1): LogoRaster | null {
  const g = canvas.getContext('2d', { willReadFrequently: true })
  if (!g) return null
  try {
    const s = samplePixels(g.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, grow)
    return s.fill.length ? { samples: s } : null
  }
  catch {
    // a tainted canvas (old browsers with SVG images) → the caller falls back to the glyph
    return null
  }
}

/**
 * Pick k points spread evenly over a point set (jittered grid): every cell of
 * the shape gets one particle before any cell gets two, so outlines and small
 * details come out crisp instead of clumpy.
 */
function spread(pts: Px[], k: number, r: () => number): Px[] {
  if (!pts.length || k <= 0) return []
  const area = pts.length / (RASTER * RASTER)
  const c = Math.sqrt(area / k) * 0.92
  const buckets = new Map<number, Px[]>()
  for (const p of pts) {
    const key = Math.floor(p.u / c) * 4096 + Math.floor(p.v / c)
    const b = buckets.get(key)
    if (b) b.push(p)
    else buckets.set(key, [p])
  }
  const cells = [...buckets.values()]
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1))
    ;[cells[i], cells[j]] = [cells[j]!, cells[i]!]
  }
  const out: Px[] = []
  for (let i = 0; i < k; i++) {
    const cell = cells[i % cells.length]!
    out.push(cell[Math.floor(r() * cell.length)]!)
  }
  return out
}

const srgb = new THREE.Color()
function pxColor(p: Px): RGB {
  srgb.setRGB(p.r / 255, p.g / 255, p.b / 255, THREE.SRGBColorSpace)
  return [srgb.r, srgb.g, srgb.b]
}

export interface GlyphOptions {
  color: string
  accent?: string
  /** a third colour for sparkles */
  spark?: string
  scale?: number
  offset?: [number, number]
  halo?: boolean
  seed?: number
  /** size of the glass heptagon behind the symbol (relative to the stage) */
  backdrop?: number
  /** opacity of that glass heptagon (0 hides it; it stays in the scene) */
  backdropOpacity?: number
}

/**
 * Shared body of symbol formations: outline = heptagonal tiles, interior =
 * balls with depth ("pillowed"), plus an orbiting halo in the accent colour.
 * `colorOf` picks each particle's colour (a gradient for icons, the real pixel
 * colour for logos); `layered` pushes lighter logo layers slightly forward.
 */
function symbolFormation(n: number, key: string, s: Samples, o: GlyphOptions, colorOf: (p: Px, edge: boolean, r: () => number) => RGB, layered: boolean): Formation {
  const f = alloc(n)
  const r = rng(o.seed ?? key.length * 131 + 17)
  const base = hexRgb(o.color)
  const accent = hexRgb(o.accent ?? o.color)
  const dens = densityScale(n)
  const S = (o.scale ?? 1) * 1.9
  const [ox, oy] = o.offset ?? [0, 0]
  const glyphN = Math.floor(n * (o.halo === false ? 0.94 : 0.86))
  const edgeN = s.edge.length ? Math.floor(glyphN * 0.3) : 0
  const map = (u: number, v: number): [number, number] => [(u - 0.5) * S + ox, (0.5 - v) * S + oy]
  const lum = (p: Px) => (p.r * 0.3 + p.g * 0.55 + p.b * 0.15) / 255
  let i = 0
  for (const p of spread(s.edge, edgeN, r)) {
    const [x, y] = map(p.u, p.v)
    const z = 0.1 + (layered ? lum(p) * 0.08 : 0) + (r() - 0.5) * 0.04
    // outline tiles stay readable even when the cloud is dense
    put(f, i++, x, y, z, colorOf(p, true, r), (0.5 + r() * 0.3) / Math.sqrt(dens), 1)
  }
  for (const p of spread(s.fill, glyphN - i, r)) {
    const [x, y] = map(p.u + (r() - 0.5) * 0.004, p.v + (r() - 0.5) * 0.004)
    // pillow: centre of mass pushed forward
    const dz = (1 - Math.min(1, Math.hypot(p.u - 0.5, p.v - 0.5) * 1.6)) * 0.2 + (layered ? lum(p) * 0.1 : 0)
    put(f, i++, x, y, dz + (r() - 0.5) * 0.08, colorOf(p, false, r), 0.55 + r() * 0.6, 0)
  }
  if (o.halo !== false) {
    const haloN = Math.min(n - i, Math.floor(n * 0.1))
    for (let k = 0; k < haloN; k++, i++) {
      const a = r() * Math.PI * 2
      const rr = S * (0.72 + r() * 0.2)
      put(f, i, Math.cos(a) * rr + ox, Math.sin(a) * rr * 0.34 + oy, Math.sin(a) * rr * 0.5, mixRgb(accent, [1, 1, 1], 0.3), 0.22 + r() * 0.3, r() < 0.2 ? 1 : 0)
      f.orbit[i] = 0.35 + r() * 0.25
    }
  }
  reserve(f, i, n, r, base)
  return {
    key, ...f, spin: 0,
    animate: (t, k, out) => {
      // gentle breathing so the symbol feels alive
      out.z += Math.sin(t * 1.4 + k * 0.37) * 0.015
      return undefined
    },
    hepta: { x: 0, y: 0, z: -2.2, scale: o.backdrop ?? 1.6, opacity: o.backdropOpacity ?? 0.5 },
  }
}

/** A symbol (icon path data) made of particles, coloured with a gradient */
export function glyphFormation(n: number, key: string, paths: string[], o: GlyphOptions): Formation {
  const base = hexRgb(o.color)
  const accent = hexRgb(o.accent ?? o.color)
  const spark = hexRgb(o.spark ?? 'ffffff')
  const deep = mixRgb(base, [0.02, 0.02, 0.05], 0.45)
  return symbolFormation(n, key, rasterGlyph(paths), o, (p, edge, r) => {
    if (edge) return mixRgb(accent, base, p.v)
    if (r() < 0.04) return spark
    const t = p.v * 0.85 + r() * 0.15
    return mixRgb(mixRgb(base, accent, t * 0.6), deep, r() * 0.35)
  }, false)
}

/** A project's official logo made of particles, in the logo's own colours */
export function logoFormation(n: number, key: string, logo: LogoRaster, o: GlyphOptions): Formation {
  return symbolFormation(n, key, logo.samples, o, (p, edge, r) => {
    const c = pxColor(p)
    if (edge) return mixRgb(c, [1, 1, 1], 0.12)
    if (r() < 0.025) return mixRgb(c, [1, 1, 1], 0.6)
    // a little shading variety so the surface reads as many particles
    return mixRgb(c, [0.02, 0.02, 0.05], r() * 0.22)
  }, true)
}

/** Live: a flowing data landscape of small balls, seen from above */
export function waveField(n: number, key = 'live'): Formation {
  const f = alloc(n)
  const r = rng(5)
  // a denser cloud gets a finer grid, same footprint
  const cols = Math.round(Math.sqrt(n * 0.9 * 1.26))
  const rows = Math.floor((n * 0.9) / cols)
  const stops = ['38bdf8', '6366f1', 'a855f7', 'ec4899'].map(hexRgb)
  let i = 0
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++, i++) {
      const u = x / (cols - 1)
      const v = y / (rows - 1)
      put(f, i, (u - 0.5) * 2.4, -0.05, (v - 0.5) * 1.9, gradient(stops, u * 0.7 + v * 0.3), 0.55 + r() * 0.25, 0)
    }
  }
  reserve(f, i, n, r, stops[0]!)
  return {
    key, ...f, spin: 0, tilt: 0.62,
    animate: (t, k, out) => {
      if (k >= cols * rows) return undefined
      const x = out.x
      const z = out.z
      out.y += Math.sin(x * 2.6 + t * 1.3) * 0.1 + Math.cos(z * 3.1 + t * 0.9) * 0.08 + Math.sin((x + z) * 1.6 - t * 0.7) * 0.05
      return undefined
    },
    hepta: { x: 0, y: 0.05, z: -2.2, scale: 1.35, opacity: 0.4 },
  }
}

/** size of a tile's thickness per unit of stretch (see the engine's tile geometry) */
const BAR_UNIT = 0.42 * PARTICLE_BASE * 1.15

/** GitHub: a 7-row contribution graph made of heptagonal columns */
export function contributionGraph(n: number, key = 'github'): Formation {
  const f = alloc(n)
  const r = rng(12)
  const weeks = 22
  const days = 7
  const dens = densityScale(n)
  // columns keep their footprint whatever the particle count
  const cellS = 1.35 / dens
  const greens = ['0e4429', '006d32', '26a641', '39d353'].map(hexRgb)
  const unit = BAR_UNIT * dens * cellS
  let i = 0
  /** column heights in unit space */
  const heights: number[] = []
  for (let w = 0; w < weeks; w++) {
    for (let d = 0; d < days; d++, i++) {
      const level = Math.min(3, Math.floor(Math.pow(r(), 1.5) * 4.2))
      heights[i] = 0.04 + level * 0.15 + r() * 0.05
      put(f, i, (w / (weeks - 1) - 0.5) * 2.3, -0.12 + heights[i]! / 2, (d / (days - 1) - 0.5) * 0.78, greens[level]!, cellS, 1)
      f.stretch[i] = heights[i]! / unit
    }
  }
  // sparkles above the graph
  const sparkN = Math.floor(n * 0.06)
  for (let k = 0; k < sparkN; k++, i++) {
    put(f, i, (r() - 0.5) * 2.5, 0.25 + r() * 0.6, (r() - 0.5) * 0.9, greens[3]!, 0.25 + r() * 0.25, 0)
    f.orbit[i] = 0.05 + r() * 0.08
  }
  const cells = weeks * days
  reserve(f, i, n, r, greens[1]!)
  return {
    key, ...f, spin: 0, tilt: 0.5,
    animate: (t, k, out) => {
      if (k >= cells) return
      const w = Math.floor(k / days)
      // a wave of commits running across the weeks; columns grow from the floor
      const wave = Math.max(0, Math.sin(t * 1.6 - w * 0.35))
      const h = heights[k]! * (0.8 + wave * 0.5)
      out.y += (h - heights[k]!) / 2
      return h / unit
    },
    hepta: { x: 0, y: 0.05, z: -2.2, scale: 1.35, opacity: 0.4 },
  }
}

/** Blog: an open book with pages fluttering around it */
export function bookFormation(n: number, key: string, paths: string[]): Formation {
  const base = glyphFormation(n, key, paths, { color: 'f59e0b', accent: 'fde68a', spark: 'ffffff', halo: false, seed: 77, backdrop: 1.3 })
  const r = rng(78)
  // turn part of the reserve into flying "pages" (flat tiles)
  let start = 0
  for (let i = 0; i < n; i++) {
    if (base.scale[i] === 0) {
      start = i
      break
    }
  }
  const pages = Math.min(n - start, Math.floor(n * 0.08))
  for (let k = 0; k < pages; k++) {
    const i = start + k
    const a = r() * Math.PI * 2
    const rr = 1.15 + r() * 0.5
    base.pos[i * 3] = Math.cos(a) * rr
    base.pos[i * 3 + 1] = Math.sin(a) * rr * 0.55 + 0.2
    base.pos[i * 3 + 2] = (r() - 0.5) * 0.8
    const c = hexRgb(r() < 0.5 ? 'fff7ed' : 'fde68a')
    base.col.set(c, i * 3)
    base.scale[i] = 0.5 + r() * 0.3
    base.poly[i] = 1
    base.stretch[i] = 0.25
    base.orbit[i] = 0.18 + r() * 0.14
  }
  return base
}

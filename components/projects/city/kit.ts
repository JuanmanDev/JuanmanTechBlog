/**
 * Three.js building blocks shared by the grid city and the street city:
 * materials, canvas textures, people (meshes + an instanced crowd), vehicles,
 * trees, lamps, traffic lights, street furniture and background buildings.
 *
 * Conventions
 * - Every factory builds in local space with the *front* facing +z (vehicles
 *   face +x), standing on y = 0. Callers position/rotate the returned group.
 * - Flat overlays (markings, paths, pads) use `decalMat()` so they never
 *   z-fight with what is underneath; solid pieces never share a face plane.
 * - Anything that moves after construction is tagged with `markDyn()`, so
 *   `bakeStatic()` can merge the rest into one draw call per material.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { CityProject } from './cityData'
import type { CitySfx } from './sfx'
import {
  anisotropy, aoBoxTexture, aoTexture, asphaltTexture, clearFxCaches, concreteTexture, grassTexture, paversTexture,
  patchFoliage, patchWindows, waterNormalTexture,
} from './shaderFx'

// ---------------------------------------------------------------------------
// shared runtime environment passed to every animated object
// ---------------------------------------------------------------------------

export interface CityEnv {
  t: number
  dt: number
  /** 0 = full day, 1 = deep night */
  night: number
  selectedId: string | null
  hoveredId: string | null
  alarmId: string | null
  sfx: CitySfx
  /** world-space rooftop anchors of every project building */
  peers: THREE.Vector3[]
  /** world-space group for effects that leave the building (packets, coins…) */
  fx: THREE.Group
  /** world position of a police unit with its siren on (traffic yields) */
  siren: THREE.Vector3 | null
  /** shared instanced crowd (buildings place their guards/residents in it) */
  crowd?: Crowd
  /** multiplier for night glow (windows, street lamps, headlight pools); default 1 */
  glow?: number
}

export function seeded(seed: number) {
  let s = Math.floor(seed) % 2147483647
  if (s <= 0) s += 2147483646
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

// ---------------------------------------------------------------------------
// material / geometry caches
// ---------------------------------------------------------------------------

const matCache = new Map<string, THREE.MeshStandardMaterial>()

const toColor = (c: string | number) => (typeof c === 'string' ? new THREE.Color(c.startsWith('#') ? c : '#' + c) : new THREE.Color(c))

export function mat(color: string | number, opts: { rough?: number, metal?: number, emissive?: string | number, ei?: number } = {}) {
  const key = `${color}|${opts.rough ?? 0.8}|${opts.metal ?? 0}|${opts.emissive ?? ''}|${opts.ei ?? 0}`
  let m = matCache.get(key)
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: toColor(color), roughness: opts.rough ?? 0.8, metalness: opts.metal ?? 0 })
    if (opts.emissive !== undefined) {
      m.emissive = toColor(opts.emissive)
      m.emissiveIntensity = opts.ei ?? 1
    }
    matCache.set(key, m)
  }
  return m
}

/**
 * Material for flat overlays lying on another surface (road paint, paths,
 * lawns on lots…). `layer` 1..4 pulls it progressively toward the camera in
 * depth, so coplanar-ish surfaces never flicker.
 */
export function decalMat(color: string | number, layer = 1, opts: { rough?: number, emissive?: string, ei?: number } = {}) {
  const key = `decal|${color}|${layer}|${opts.rough ?? 0.9}|${opts.emissive ?? ''}|${opts.ei ?? 0}`
  let m = matCache.get(key)
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color: toColor(color),
      roughness: opts.rough ?? 0.9,
      polygonOffset: true,
      polygonOffsetFactor: -layer * 1.5,
      polygonOffsetUnits: -layer * 4,
    })
    if (opts.emissive) {
      m.emissive = toColor(opts.emissive)
      m.emissiveIntensity = opts.ei ?? 1
    }
    matCache.set(key, m)
  }
  return m
}

/** unique (non-cached) emissive material, for lights that animate independently */
export function glowMat(color: string | number, intensity = 1) {
  const c = toColor(color)
  return new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: intensity, roughness: 0.4 })
}

const geoCache = new Map<string, THREE.BufferGeometry>()
export function geo<T extends THREE.BufferGeometry>(key: string, make: () => T): T {
  let g = geoCache.get(key)
  if (!g) {
    g = make()
    geoCache.set(key, g)
  }
  return g as T
}

export function clearKitCaches() {
  matCache.forEach(m => m.dispose())
  matCache.clear()
  geoCache.forEach(g => g.dispose())
  geoCache.clear()
  lampMats = null
  glowTex = null
  fillerAtlas = null
  vcCache.forEach(m => m.dispose())
  vcCache.clear()
  special.forEach(m => m.dispose())
  special.clear()
  vehicleMats = null
  clearFxCaches()
}

// shared vertex-coloured materials used by bakeStatic (one per roughness/metal bucket)
const vcCache = new Map<string, THREE.MeshStandardMaterial>()
function vcMat(rough: number, metal: number, foliage = false) {
  const key = `${rough}|${metal}|${foliage}`
  let m = vcCache.get(key)
  if (!m) {
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal })
    if (foliage) patchFoliage(m)
    vcCache.set(key, m)
  }
  return m
}

/** plain, untextured, non-emissive opaque material → can be merged by colour */
function isPlain(m: THREE.Material): m is THREE.MeshStandardMaterial {
  const s = m as THREE.MeshStandardMaterial
  return !!s.isMeshStandardMaterial && !s.map && !s.emissiveMap && !s.normalMap && !s.transparent && !s.polygonOffset && !s.vertexColors
    && !s.userData.patched && s.emissive.r + s.emissive.g + s.emissive.b === 0 && s.side === THREE.FrontSide
}

// materials with special behaviour (textured, animated, patched)
const special = new Map<string, THREE.Material>()
function specialMat<T extends THREE.Material>(key: string, make: () => T): T {
  let m = special.get(key) as T | undefined
  if (!m) {
    m = make()
    special.set(key, m)
  }
  return m
}

/** leaves & bushes: sway in the wind (bakeStatic keeps them in a wind bucket) */
export function leafMat(color: string) {
  return specialMat(`leaf|${color}`, () => {
    const m = new THREE.MeshStandardMaterial({ color: toColor(color), roughness: 0.92 })
    m.userData.foliage = true
    return patchFoliage(m)
  })
}

export type GroundKind = 'asphalt' | 'pavers' | 'grass' | 'concrete' | 'plaza' | 'path'

/**
 * Textured ground surfaces. Their UVs are rewritten in world space by
 * bakeStatic (`userData.worldUV` = tiles per unit), so texture scale is
 * identical on every piece and seams line up.
 */
export function groundMat(kind: GroundKind, layer = 0) {
  return specialMat(`ground|${kind}|${layer}`, () => {
    const cfg = {
      asphalt: { map: asphaltTexture(), s: 0.5, color: 'ffffff', rough: 0.95 },
      pavers: { map: paversTexture(), s: 0.5, color: 'ffffff', rough: 0.9 },
      grass: { map: grassTexture(), s: 0.45, color: 'ffffff', rough: 1 },
      concrete: { map: concreteTexture(), s: 0.34, color: 'ffffff', rough: 0.92 },
      plaza: { map: paversTexture(), s: 0.8, color: 'f3e3c8', rough: 0.9 },
      path: { map: concreteTexture(), s: 0.9, color: 'e3d2a8', rough: 1 },
    }[kind]
    const m = new THREE.MeshStandardMaterial({ map: cfg.map, color: toColor(cfg.color), roughness: cfg.rough })
    if (layer) {
      m.polygonOffset = true
      m.polygonOffsetFactor = -layer * 1.5
      m.polygonOffsetUnits = -layer * 4
    }
    m.userData.worldUV = cfg.s
    return m
  })
}

/** water with a slowly drifting ripple normal map: it reflects the sky */
export function waterMat(color = '2f79c9') {
  return specialMat(`water|${color}`, () => {
    const m = new THREE.MeshStandardMaterial({ color: toColor(color), roughness: 0.04, metalness: 0.12, normalMap: waterNormalTexture(), normalScale: new THREE.Vector2(0.4, 0.4) })
    m.envMapIntensity = 1.5
    m.userData.worldUV = 0.9
    return m
  })
}

export function updateWater(t: number) {
  waterNormalTexture().offset.set(t * 0.021, t * 0.013)
}

function aoMaterial(boxy: boolean) {
  return specialMat(`ao|${boxy}`, () => new THREE.MeshBasicMaterial({
    map: boxy ? aoBoxTexture() : aoTexture(), transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6,
  }))
}

/** soft contact shadow (ambient occlusion) under a footprint of w × d */
export function aoDecal(w: number, d: number, boxy = true, y = 0.004) {
  const m = new THREE.Mesh(geo('aoPlane', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), aoMaterial(boxy))
  m.scale.set(w, 1, d)
  m.position.y = y
  m.renderOrder = 1
  return m
}

/** tag an object whose transform/visibility changes after construction */
export function markDyn<T extends THREE.Object3D>(o: T): T {
  o.userData.dyn = true
  return o
}

/** tiny meshes don't need to cast shadows: halves the shadow-pass draw calls */
export function trimShadows(root: THREE.Object3D, minRadius = 0.18) {
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh || !m.castShadow) return
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere()
    const s = Math.max(m.scale.x, m.scale.y, m.scale.z)
    if (m.geometry.boundingSphere!.radius * s < minRadius) m.castShadow = false
  })
  return root
}

export function box(w: number, h: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0, shadow = true) {
  const mesh = new THREE.Mesh(geo(`box${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d)), m)
  mesh.position.set(x, y, z)
  mesh.castShadow = shadow
  mesh.receiveShadow = true
  return mesh
}

/** thin flat slab for overlays (uses the decal material given) */
export function slab(w: number, d: number, m: THREE.Material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geo(`slab${w}|${d}`, () => new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2)), m)
  mesh.position.set(x, y, z)
  mesh.receiveShadow = true
  return mesh
}

export function cyl(rt: number, rb: number, h: number, m: THREE.Material, seg = 12, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geo(`cyl${rt}|${rb}|${h}|${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)), m)
  mesh.position.set(x, y, z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

export function sphere(r: number, m: THREE.Material, x = 0, y = 0, z = 0, seg = 12) {
  const mesh = new THREE.Mesh(geo(`sph${r}|${seg}`, () => new THREE.SphereGeometry(r, seg, Math.max(6, Math.round(seg * 0.7)))), m)
  mesh.position.set(x, y, z)
  mesh.castShadow = true
  return mesh
}

// ---------------------------------------------------------------------------
// canvas textures
// ---------------------------------------------------------------------------

export function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return { c, g: c.getContext('2d')! }
}

export function tex(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = anisotropy()
  return t
}

/** data texture (roughness, thresholds…): no colour-space conversion */
export function texLinear(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.NoColorSpace
  t.anisotropy = anisotropy()
  return t
}

export function drawGlyph(g: CanvasRenderingContext2D, glyph: string[], x: number, y: number, size: number, color: string) {
  g.save()
  g.translate(x, y)
  g.scale(size / 24, size / 24)
  g.fillStyle = color
  for (const d of glyph) g.fill(new Path2D(d))
  g.restore()
}

export function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath()
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}

/** wall sign: icon tile + project title (also used as its own emissive map) */
export function signTexture(p: Pick<CityProject, 'title' | 'color' | 'glyph'>) {
  const { c, g } = canvas(512, 128)
  roundRect(g, 4, 4, 504, 120, 26)
  const grd = g.createLinearGradient(0, 0, 0, 128)
  grd.addColorStop(0, '#111827')
  grd.addColorStop(1, '#030712')
  g.fillStyle = grd
  g.fill()
  g.lineWidth = 6
  g.strokeStyle = '#' + p.color
  g.stroke()
  roundRect(g, 16, 16, 96, 96, 20)
  g.fillStyle = '#' + p.color
  g.fill()
  drawGlyph(g, p.glyph, 28, 28, 72, '#ffffff')
  g.fillStyle = '#ffffff'
  let size = 54
  g.font = `800 ${size}px system-ui, sans-serif`
  while (g.measureText(p.title).width > 370 && size > 24) {
    size -= 2
    g.font = `800 ${size}px system-ui, sans-serif`
  }
  g.textBaseline = 'middle'
  g.fillText(p.title, 128, 66)
  return tex(c)
}

export type FacadeStyle = 'office' | 'residential' | 'brick'

/*
 * Facade maps. Besides colour and emissive (window light) we paint a data map:
 *   G = roughness (glass is shiny and reflects the sky, walls are matte)
 *   B = the window's switch-on threshold → windows light up one by one at dusk
 */
const ROUGH_WALL = 'rgb(0,214,255)'
const ROUGH_FRAME = 'rgb(0,150,255)'
const roughGlass = (th: number) => `rgb(0,34,${th})`

/**
 * Draws one window cell (frame, glass, mullions, sill, blinds) into the colour,
 * emissive and data canvases.
 */
function drawWindow(a: CanvasRenderingContext2D, e: CanvasRenderingContext2D, r: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, style: FacadeStyle, rand: () => number, glass: string, warm: string, litChance: number) {
  a.fillStyle = style === 'brick' ? 'rgba(245,240,230,0.95)' : 'rgba(255,255,255,0.55)'
  a.fillRect(x - 2, y - 2, w + 4, h + 4)
  r.fillStyle = ROUGH_FRAME
  r.fillRect(x - 2, y - 2, w + 4, h + 4)
  const grd = a.createLinearGradient(x, y, x + w, y + h)
  grd.addColorStop(0, '#' + glass)
  grd.addColorStop(0.6, '#5b86b0')
  grd.addColorStop(1, '#a9cbe8')
  a.fillStyle = grd
  a.fillRect(x, y, w, h)
  a.fillStyle = 'rgba(255,255,255,0.18)'
  a.beginPath()
  a.moveTo(x + w * 0.2, y)
  a.lineTo(x + w * 0.45, y)
  a.lineTo(x + w * 0.1, y + h)
  a.lineTo(x, y + h)
  a.lineTo(x, y + h * 0.7)
  a.fill()
  const lit = rand() < litChance
  const th = lit ? Math.floor(16 + rand() * 228) : 255
  r.fillStyle = roughGlass(th)
  r.fillRect(x, y, w, h)
  const blind = rand()
  if (blind < 0.25) {
    const bh = h * (0.25 + rand() * 0.45)
    a.fillStyle = 'rgba(241,236,222,0.85)'
    a.fillRect(x, y, w, bh)
    r.fillStyle = `rgb(0,205,${th})`
    r.fillRect(x, y, w, bh)
  }
  else if (style === 'residential' && blind < 0.4) {
    a.fillStyle = ['rgba(220,38,38,0.55)', 'rgba(59,130,246,0.5)', 'rgba(250,204,21,0.5)'][Math.floor(rand() * 3)]!
    a.fillRect(x, y, w * 0.28, h)
    a.fillRect(x + w * 0.72, y, w * 0.28, h)
  }
  a.fillStyle = 'rgba(255,255,255,0.6)'
  a.fillRect(x + w / 2 - 1, y, 2, h)
  if (style !== 'office') a.fillRect(x, y + h * 0.45, w, 2)
  a.fillStyle = 'rgba(0,0,0,0.22)'
  a.fillRect(x - 3, y + h + 2, w + 6, 3)
  if (lit) {
    const tv = rand() < 0.12
    e.fillStyle = tv ? '#8fb8ff' : rand() < 0.85 ? '#' + warm : '#fff1d6'
    e.globalAlpha = 0.55 + rand() * 0.45
    e.fillRect(x, y, w, h)
    // warmer lamp glow toward the bottom of the room
    e.globalAlpha = 0.35
    e.fillStyle = '#ffe9b8'
    e.fillRect(x, y + h * 0.6, w, h * 0.4)
    e.globalAlpha = 1
  }
}

function drawShopfront(a: CanvasRenderingContext2D, e: CanvasRenderingContext2D, r: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, withDoor: boolean, rand: () => number) {
  a.fillStyle = 'rgba(15,23,42,0.85)'
  a.fillRect(x, y, w, h)
  const grd = a.createLinearGradient(x, y, x, y + h)
  grd.addColorStop(0, '#1e3a5f')
  grd.addColorStop(1, '#7ea7cf')
  a.fillStyle = grd
  a.fillRect(x + 2, y + 2, w - 4, h - 4)
  // shops switch on early in the evening
  r.fillStyle = roughGlass(Math.floor(8 + rand() * 40))
  r.fillRect(x + 2, y + 2, w - 4, h - 4)
  if (withDoor) {
    a.fillStyle = '#374151'
    a.fillRect(x + w / 2 - 7, y + 4, 14, h - 4)
    a.fillStyle = '#fbbf24'
    a.fillRect(x + w / 2 + 3, y + h / 2, 2, 3)
  }
  e.fillStyle = rand() < 0.5 ? '#ffe2a8' : '#fff7e0'
  e.globalAlpha = 0.85
  e.fillRect(x + 2, y + 2, w - 4, h - 4)
  e.globalAlpha = 1
}

function wallTexture(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, wall: string, style: FacadeStyle, rand: () => number) {
  g.fillStyle = '#' + wall
  g.fillRect(x, y, w, h)
  if (style === 'brick') {
    g.fillStyle = 'rgba(0,0,0,0.07)'
    for (let yy = y; yy < y + h; yy += 6) {
      g.fillRect(x, yy, w, 1)
      const off = ((yy - y) / 6) % 2 ? 6 : 0
      for (let xx = x + off; xx < x + w; xx += 12) g.fillRect(xx, yy, 1, 6)
    }
  }
  for (let i = 0; i < (w * h) / 90; i++) {
    g.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)'
    g.fillRect(x + rand() * w, y + rand() * h, 2, 2)
  }
  // soft grime toward the ground
  const grime = g.createLinearGradient(0, y + h * 0.7, 0, y + h)
  grime.addColorStop(0, 'rgba(0,0,0,0)')
  grime.addColorStop(1, 'rgba(40,30,20,0.08)')
  g.fillStyle = grime
  g.fillRect(x, y + h * 0.7, w, h * 0.3)
}

/**
 * Window-grid facade: colour map, emissive map (window light) and data map
 * (roughness + switch-on thresholds). The bottom row is a ground floor.
 */
export function facadeTextures(wall: string, cols: number, rows: number, seed: number, opts: { style?: FacadeStyle, warm?: string, glass?: string, shop?: boolean } = {}) {
  const cw = 32
  const ch = 40
  const W = cols * cw
  const H = rows * ch
  const a = canvas(W, H)
  const e = canvas(W, H)
  const r = canvas(W, H)
  const rand = seeded(seed)
  const style = opts.style ?? 'office'
  wallTexture(a.g, 0, 0, W, H, wall, style, rand)
  e.g.fillStyle = '#000'
  e.g.fillRect(0, 0, W, H)
  r.g.fillStyle = ROUGH_WALL
  r.g.fillRect(0, 0, W, H)
  a.g.fillStyle = 'rgba(0,0,0,0.08)'
  for (let c = 0; c <= cols; c += 2) a.g.fillRect(c * cw - 2, 0, 4, H)
  a.g.fillStyle = 'rgba(255,255,255,0.12)'
  for (let row = 1; row < rows; row++) a.g.fillRect(0, row * ch - 3, W, 3)
  for (let row = 0; row < rows; row++) {
    const ground = row === rows - 1 && rows > 1
    for (let c = 0; c < cols; c++) {
      if (ground && opts.shop !== false) drawShopfront(a.g, e.g, r.g, c * cw + 3, row * ch + 8, cw - 6, ch - 8, c === Math.floor(cols / 2), rand)
      else drawWindow(a.g, e.g, r.g, c * cw + 7, row * ch + 9, 18, 22, style, rand, opts.glass ?? '1e3a5f', opts.warm ?? 'ffd9a0', 0.62)
    }
  }
  a.g.fillStyle = 'rgba(0,0,0,0.25)'
  a.g.fillRect(0, H - 4, W, 4)
  return { map: tex(a.c), emissive: tex(e.c), data: texLinear(r.c) }
}

/** facade material: sky-reflecting glass + windows that light up at dusk */
function facadeMaterial(t: { map: THREE.Texture, emissive: THREE.Texture, data: THREE.Texture }) {
  const m = new THREE.MeshStandardMaterial({
    map: t.map, emissiveMap: t.emissive, roughnessMap: t.data, roughness: 1, metalness: 0.06,
    emissive: 0xffffff, emissiveIntensity: 1.2,
  })
  return patchWindows(m)
}

/** material array for a box whose four walls carry the facade */
export function facadeMaterials(wall: string, w: number, h: number, d: number, seed: number, roofColor: string, style: FacadeStyle = 'office') {
  const rows = Math.max(1, Math.round(h / 0.42))
  const colsW = Math.max(2, Math.round(w / 0.32))
  const colsD = Math.max(2, Math.round(d / 0.32))
  const front = facadeMaterial(facadeTextures(wall, colsW, rows, seed, { style }))
  const side = facadeMaterial(facadeTextures(wall, colsD, rows, seed + 7, { style }))
  const roof = mat(roofColor, { rough: 0.9 })
  // +x, -x, +y, -y, +z, -z
  const arr = [side, side, roof, roof, front, front]
  return { arr, lit: [front, side] }
}

// ---------------------------------------------------------------------------
// background buildings: one shared facade atlas → the whole backdrop bakes
// into a couple of draw calls
// ---------------------------------------------------------------------------

const ATLAS_TILES = 8
const ATLAS_TILE_W = 256
const ATLAS_ROW_H = 40
const ATLAS_ROWS = 25
const ATLAS_H = 1024
const ATLAS_COLS = 8
let fillerAtlas: { mat: THREE.MeshStandardMaterial, backdrop: THREE.MeshStandardMaterial | null } | null = null

function getFillerAtlas() {
  if (fillerAtlas) return fillerAtlas
  const W = ATLAS_TILE_W * ATLAS_TILES
  const a = canvas(W, ATLAS_H)
  const e = canvas(W, ATLAS_H)
  const r = canvas(W, ATLAS_H)
  e.g.fillStyle = '#000'
  e.g.fillRect(0, 0, W, ATLAS_H)
  r.g.fillStyle = ROUGH_WALL
  r.g.fillRect(0, 0, W, ATLAS_H)
  const walls = ['e7e5e4', 'fde68a', 'fecaca', 'bfdbfe', 'e9d5ff', 'fed7aa', 'd9f99d', 'cbd5e1']
  const styles: FacadeStyle[] = ['office', 'residential', 'brick', 'residential', 'office', 'brick', 'residential', 'office']
  const rand = seeded(99)
  for (let k = 0; k < ATLAS_TILES; k++) {
    const x0 = k * ATLAS_TILE_W
    wallTexture(a.g, x0, 0, ATLAS_TILE_W, ATLAS_H, walls[k]!, styles[k]!, rand)
    for (let row = 0; row < ATLAS_ROWS; row++) {
      const y = ATLAS_H - (row + 1) * ATLAS_ROW_H
      a.g.fillStyle = 'rgba(255,255,255,0.12)'
      a.g.fillRect(x0, y + ATLAS_ROW_H - 3, ATLAS_TILE_W, 3)
      for (let c = 0; c < ATLAS_COLS; c++) {
        const x = x0 + c * 32
        if (row === 0) drawShopfront(a.g, e.g, r.g, x + 3, y + 8, 26, 32, c % 3 === 1, rand)
        else drawWindow(a.g, e.g, r.g, x + 7, y + 9, 18, 22, styles[k]!, rand, '1e3a5f', 'ffd9a0', 0.58)
      }
    }
  }
  fillerAtlas = { mat: facadeMaterial({ map: tex(a.c), emissive: tex(e.c), data: texLinear(r.c) }), backdrop: null }
  return fillerAtlas
}

/**
 * Same atlas, tinted toward a cool haze: distant skyline blocks recede behind
 * the project buildings instead of competing with them (one extra draw call).
 */
function fillerBackdropMat() {
  const atlas = getFillerAtlas()
  if (!atlas.backdrop) {
    const m = new THREE.MeshStandardMaterial({
      map: atlas.mat.map, emissiveMap: atlas.mat.emissiveMap, roughnessMap: atlas.mat.roughnessMap,
      roughness: 1, metalness: 0.02, color: 0x9aa6b8, emissive: 0xffffff, emissiveIntensity: 0.5,
    })
    atlas.backdrop = patchWindows(m)
  }
  return atlas.backdrop
}

/** window glow strength follows the night (switch-on itself is in the shader) */
export function updateFillers(env: CityEnv) {
  if (!fillerAtlas) return
  const glow = env.glow ?? 1
  fillerAtlas.mat.emissiveIntensity = (0.85 + env.night * 0.55) * glow
  if (fillerAtlas.backdrop) fillerAtlas.backdrop.emissiveIntensity = (0.4 + env.night * 0.25) * glow
}

/** box walls only (no caps), UVs mapped into one tile of the facade atlas */
function atlasWalls(w: number, h: number, d: number, tile: number) {
  const g = new THREE.BoxGeometry(w, h, d)
  const idx = Array.from(g.index!.array)
  // faces: px, nx, py, ny, pz, nz — 6 indices each; keep the four walls
  g.setIndex([...idx.slice(0, 12), ...idx.slice(24, 36)])
  g.clearGroups()
  const uv = g.attributes.uv as THREE.BufferAttribute
  const rows = THREE.MathUtils.clamp(Math.round(h / 0.42), 1, ATLAS_ROWS)
  const u0 = tile / ATLAS_TILES
  const vMax = (rows * ATLAS_ROW_H) / ATLAS_H
  // inset by ~1.5 texels so mipmaps never bleed the neighbour tile into edges
  const inset = 1.5 / (ATLAS_TILE_W * ATLAS_TILES)
  for (let face = 0; face < 6; face++) {
    const width = face < 2 ? d : w
    const cols = THREE.MathUtils.clamp(Math.round(width / 0.3), 2, ATLAS_COLS)
    const uMax = cols / (ATLAS_COLS * ATLAS_TILES)
    for (let v = 0; v < 4; v++) {
      const i = face * 4 + v
      uv.setXY(i, u0 + inset + uv.getX(i) * (uMax - inset * 2), uv.getY(i) * vMax)
    }
  }
  return g
}

/**
 * Generic city building (fully static → bake it). Roof slab + parapet,
 * rooftop clutter, optional shop awning and balconies, contact shadow.
 */
export function makeFillerBuilding(rand: () => number, w: number, d: number, h: number, opts: { awning?: boolean, balconies?: boolean, backdrop?: boolean } = {}) {
  const g = new THREE.Group()
  const atlas = getFillerAtlas()
  const tile = Math.floor(rand() * ATLAS_TILES)
  const walls = new THREE.Mesh(atlasWalls(w, h, d, tile), opts.backdrop ? fillerBackdropMat() : atlas.mat)
  walls.position.y = h / 2
  walls.castShadow = true
  walls.receiveShadow = true
  g.add(walls)
  g.add(aoDecal(w * 1.5, d * 1.5))
  const roofM = mat(['a8a29e', '78716c', '9ca3af', '57534e'][Math.floor(rand() * 4)]!, { rough: 0.95 })
  // roof slab overhangs the walls a little (never coplanar with them)
  g.add(box(w + 0.08, 0.08, d + 0.08, opts.backdrop ? mat('7d8798', { rough: 0.95 }) : roofM, 0, h + 0.04, 0))
  // backdrop blocks: muted trims and no rooftop clutter (it only adds noise far away)
  const trim = mat(opts.backdrop ? '9aa4b3' : 'e5e7eb', { rough: 0.8 })
  g.add(box(w + 0.1, 0.07, 0.04, trim, 0, h + 0.115, d / 2 + 0.03, false))
  g.add(box(w + 0.1, 0.07, 0.04, trim, 0, h + 0.115, -d / 2 - 0.03, false))
  g.add(box(0.04, 0.07, d + 0.02, trim, w / 2 + 0.03, h + 0.115, 0, false))
  g.add(box(0.04, 0.07, d + 0.02, trim, -w / 2 - 0.03, h + 0.115, 0, false))
  // cornice band just under the roof
  g.add(box(w + 0.05, 0.05, d + 0.05, mat(opts.backdrop ? '939daa' : 'd6d3d1', { rough: 0.85 }), 0, h - 0.06, 0, false))
  if (opts.backdrop) return g
  const metal = mat('9ca3af', { metal: 0.5, rough: 0.5 })
  if (rand() < 0.55) {
    // water tank on legs
    g.add(cyl(0.13, 0.13, 0.28, mat('92400e', { rough: 0.9 }), 10, w * 0.22, h + 0.26, -d * 0.2))
    g.add(cyl(0.14, 0.02, 0.1, mat('78350f'), 10, w * 0.22, h + 0.45, -d * 0.2))
    for (const [lx, lz] of [[0.09, 0.09], [-0.09, 0.09], [0.09, -0.09], [-0.09, -0.09]] as const) g.add(box(0.015, 0.12, 0.015, mat('57534e'), w * 0.22 + lx, h + 0.06, -d * 0.2 + lz, false))
  }
  if (rand() < 0.7) {
    g.add(box(0.22, 0.12, 0.2, metal, -w * 0.22, h + 0.14, d * 0.16))
    g.add(cyl(0.05, 0.05, 0.01, mat('374151'), 12, -w * 0.22, h + 0.205, d * 0.16))
  }
  if (rand() < 0.4) g.add(box(0.16, 0.1, 0.16, metal, -w * 0.28, h + 0.13, -d * 0.24))
  if (rand() < 0.35) g.add(cyl(0.008, 0.008, 0.5, mat('334155'), 4, w * 0.35, h + 0.33, d * 0.3))
  if (opts.awning ?? rand() < 0.55) {
    const cols = ['ef4444', '10b981', '3b82f6', 'f59e0b', 'ec4899', '0ea5e9']
    const aw = box(w * 0.8, 0.025, 0.24, mat(cols[Math.floor(rand() * cols.length)]!), 0, 0.4, d / 2 + 0.13)
    aw.rotation.x = 0.22
    g.add(aw)
  }
  if (opts.balconies ?? (h > 1.6 && rand() < 0.45)) {
    const rail = mat('334155', { metal: 0.4 })
    const slabM = mat('d6d3d1')
    for (let y = 1.26; y < h - 0.3; y += 0.84) {
      for (const x of [-w * 0.25, w * 0.25]) {
        g.add(box(0.36, 0.03, 0.14, slabM, x, y, d / 2 + 0.07, false))
        g.add(box(0.36, 0.08, 0.01, rail, x, y + 0.055, d / 2 + 0.138, false))
        if (rand() < 0.35) g.add(sphere(0.035, leafMat('4a8f3c'), x + 0.12, y + 0.05, d / 2 + 0.09, 6))
      }
    }
  }
  return g
}

// ---------------------------------------------------------------------------
// people
// ---------------------------------------------------------------------------

export const SKIN = ['f1c7a5', 'e0ac86', 'c68b5f', '8d5a3b', 'f5d6bf']
export const SHIRT = ['ef4444', '3b82f6', 'f59e0b', '10b981', '8b5cf6', 'ec4899', 'f8fafc', '0ea5e9', '84cc16', 'f97316', '0f766e', 'be185d']
export const PANTS = ['1f2937', '334155', '1e3a8a', '78350f', '52525b', '0f172a', '6b7280']
export const HAIR = ['1c1917', '3f2a1d', '78350f', 'd6b370', '52525b', 'b45309']

export interface PersonStyle {
  shirt?: string
  pants?: string
  skin?: string
  hair?: string
  hat?: string
  bag?: boolean
  mask?: boolean
}

/** a single rigged person made of meshes (for guards, robbers, officers…) */
export function makePerson(rand: () => number, style: PersonStyle = {}) {
  const pick = (a: string[]) => a[Math.floor(rand() * a.length)]!
  const shirt = mat(style.shirt ?? pick(SHIRT), { rough: 0.85 })
  const pants = mat(style.pants ?? pick(PANTS), { rough: 0.9 })
  const skin = mat(style.skin ?? pick(SKIN), { rough: 0.7 })
  const hair = mat(style.hair ?? pick(HAIR), { rough: 1 })
  const shoe = mat('111827')
  const g = new THREE.Group()

  const mkLimb = (m: THREE.Material, len: number, w: number, px: number, py: number) => {
    const pivot = markDyn(new THREE.Group())
    pivot.position.set(px, py, 0)
    pivot.add(box(w, len, w * 1.1, m, 0, -len / 2, 0, false))
    g.add(pivot)
    return pivot
  }
  const legL = mkLimb(pants, 0.15, 0.036, 0.024, 0.16)
  const legR = mkLimb(pants, 0.15, 0.036, -0.024, 0.16)
  legL.add(box(0.04, 0.02, 0.06, shoe, 0, -0.15, 0.01, false))
  legR.add(box(0.04, 0.02, 0.06, shoe, 0, -0.15, 0.01, false))
  const torso = new THREE.Mesh(geo('torso', () => new THREE.CapsuleGeometry(0.046, 0.075, 4, 10)), shirt)
  torso.scale.set(1, 1, 0.68)
  torso.position.y = 0.225
  torso.castShadow = true
  g.add(torso)
  const armL = mkLimb(shirt, 0.12, 0.026, 0.062, 0.275)
  const armR = mkLimb(shirt, 0.12, 0.026, -0.062, 0.275)
  armL.add(box(0.024, 0.025, 0.024, skin, 0, -0.13, 0, false))
  armR.add(box(0.024, 0.025, 0.024, skin, 0, -0.13, 0, false))
  g.add(sphere(0.04, skin, 0, 0.335, 0, 10))
  const hairCap = new THREE.Mesh(geo('hair', () => new THREE.SphereGeometry(0.043, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2)), hair)
  hairCap.position.set(0, 0.34, -0.004)
  g.add(hairCap)
  if (style.hat) {
    g.add(cyl(0.045, 0.045, 0.03, mat(style.hat), 10, 0, 0.37, 0))
    g.add(cyl(0.06, 0.06, 0.006, mat(style.hat), 10, 0, 0.356, 0.01))
  }
  if (style.mask) g.add(box(0.084, 0.02, 0.084, mat('0a0a0a'), 0, 0.34, 0, false))
  if (style.bag ?? rand() < 0.3) g.add(box(0.07, 0.09, 0.035, mat(pick(['7c2d12', '1e293b', 'a16207'])), 0, 0.23, -0.05, false))
  g.userData.limbs = { legL, legR, armL, armR }
  g.traverse((o) => {
    if (o !== torso) o.castShadow = false
  })
  g.add(bakeStatic(g))
  g.userData.baked = true
  return markDyn(g)
}

/** walking animation; `speed` 0 = idle */
export function animatePerson(g: THREE.Object3D, t: number, phase: number, speed: number) {
  const l = g.userData.limbs as { legL: THREE.Object3D, legR: THREE.Object3D, armL: THREE.Object3D, armR: THREE.Object3D }
  if (!l) return
  const amp = Math.min(1, speed * 3) * 0.6
  const s = Math.sin(t * (6 + speed * 8) + phase)
  l.legL.rotation.x = s * amp
  l.legR.rotation.x = -s * amp
  l.armL.rotation.x = -s * amp * 0.8
  l.armR.rotation.x = s * amp * 0.8
  g.position.y = (g.userData.baseY ?? 0) + Math.abs(s) * 0.008 * amp
}

/** sitting pose (on a bench or a motorbike) */
export function poseSeated(g: THREE.Object3D, arms = -0.9) {
  const l = g.userData.limbs as { legL: THREE.Object3D, legR: THREE.Object3D, armL: THREE.Object3D, armR: THREE.Object3D }
  l.legL.rotation.x = -1.35
  l.legR.rotation.x = -1.35
  l.armL.rotation.x = arms
  l.armR.rotation.x = arms
}

/**
 * Instanced crowd: every pedestrian shares 11 InstancedMeshes (one per body
 * part: torso, head, hair, legs, arms, shoes, hands), so 100 people cost 11
 * draw calls instead of ~1,000. People vary in height, colours and pose
 * (walking, standing, talking, sitting).
 */
export interface CrowdPose {
  legL?: number
  legR?: number
  armL?: number
  armR?: number
}

export class Crowd {
  readonly group = new THREE.Group()
  private parts: THREE.InstancedMesh[] = []
  private heights: number[] = []
  private n = 0
  private m = new THREE.Matrix4()
  private base = new THREE.Matrix4()
  private tmp = new THREE.Matrix4()
  private q = new THREE.Quaternion()
  private v = new THREE.Vector3()
  private s = new THREE.Vector3()
  private yAxis = new THREE.Vector3(0, 1, 0)
  private static LOCAL = {
    torso: new THREE.Matrix4().compose(new THREE.Vector3(0, 0.225, 0), new THREE.Quaternion(), new THREE.Vector3(1, 1, 0.68)),
    head: new THREE.Matrix4().makeTranslation(0, 0.335, 0),
    hair: new THREE.Matrix4().makeTranslation(0, 0.34, -0.004),
  }

  constructor(private max: number) {
    const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 })
    const geos = [
      new THREE.CapsuleGeometry(0.046, 0.075, 3, 8), // 0 torso
      new THREE.SphereGeometry(0.04, 10, 7), // 1 head
      new THREE.SphereGeometry(0.043, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), // 2 hair
      new THREE.BoxGeometry(0.036, 0.15, 0.04).translate(0, -0.075, 0), // 3 leg L
      new THREE.BoxGeometry(0.036, 0.15, 0.04).translate(0, -0.075, 0), // 4 leg R
      new THREE.BoxGeometry(0.026, 0.12, 0.029).translate(0, -0.06, 0), // 5 arm L
      new THREE.BoxGeometry(0.026, 0.12, 0.029).translate(0, -0.06, 0), // 6 arm R
      new THREE.BoxGeometry(0.04, 0.022, 0.062).translate(0, -0.158, 0.012), // 7 shoe L (follows leg L)
      new THREE.BoxGeometry(0.04, 0.022, 0.062).translate(0, -0.158, 0.012), // 8 shoe R
      new THREE.BoxGeometry(0.024, 0.026, 0.024).translate(0, -0.133, 0), // 9 hand L (follows arm L)
      new THREE.BoxGeometry(0.024, 0.026, 0.024).translate(0, -0.133, 0), // 10 hand R
    ]
    for (const [i, gg] of geos.entries()) {
      const im = new THREE.InstancedMesh(gg, white, max)
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      im.frustumCulled = false
      im.castShadow = i === 0 || i === 1
      im.receiveShadow = false
      im.count = 0
      this.parts.push(im)
      this.group.add(im)
    }
  }

  /** register a person, returns its index */
  add(rand: () => number, style: { shirt?: string, pants?: string, skin?: string, hair?: string, shoes?: string, height?: number } = {}) {
    if (this.n >= this.max) return -1
    const i = this.n++
    const pick = (a: string[]) => a[Math.floor(rand() * a.length)]!
    const c = new THREE.Color()
    const shirt = style.shirt ?? pick(SHIRT)
    const pants = style.pants ?? pick(PANTS)
    const skin = style.skin ?? pick(SKIN)
    const shoes = style.shoes ?? pick(['1f2937', 'f8fafc', '7c2d12', '111827', '334155'])
    const cols = [shirt, skin, style.hair ?? pick(HAIR), pants, pants, shirt, shirt, shoes, shoes, skin, skin]
    this.heights[i] = style.height ?? 0.9 + rand() * 0.2
    this.parts.forEach((p, k) => {
      p.setColorAt(i, c.set('#' + cols[k]))
      p.count = this.n
      if (p.instanceColor) p.instanceColor.needsUpdate = true
    })
    this.hide(i)
    return i
  }

  /**
   * Place a person. `swing` is the stride angle (radians); `pose` overrides
   * individual limb angles (sitting, waving…); `scale` 0 hides the person.
   */
  set(i: number, x: number, y: number, z: number, yaw: number, swing: number, scale = 1, pose?: CrowdPose) {
    if (i < 0) return
    this.q.setFromAxisAngle(this.yAxis, yaw)
    this.base.compose(this.v.set(x, y, z), this.q, this.s.setScalar(scale * (this.heights[i] ?? 1)))
    const p = this.parts
    p[0]!.setMatrixAt(i, this.m.multiplyMatrices(this.base, Crowd.LOCAL.torso))
    p[1]!.setMatrixAt(i, this.m.multiplyMatrices(this.base, Crowd.LOCAL.head))
    p[2]!.setMatrixAt(i, this.m.multiplyMatrices(this.base, Crowd.LOCAL.hair))
    const limb = (a: number, b: number, px: number, py: number, angle: number) => {
      this.tmp.makeRotationX(angle).setPosition(px, py, 0)
      this.m.multiplyMatrices(this.base, this.tmp)
      p[a]!.setMatrixAt(i, this.m)
      p[b]!.setMatrixAt(i, this.m)
    }
    limb(3, 7, 0.024, 0.16, pose?.legL ?? swing)
    limb(4, 8, -0.024, 0.16, pose?.legR ?? -swing)
    limb(5, 9, 0.062, 0.275, pose?.armL ?? -swing * 0.8)
    limb(6, 10, -0.062, 0.275, pose?.armR ?? swing * 0.8)
  }

  /** walking helper: stride + bob from time/phase/speed */
  walk(i: number, x: number, y: number, z: number, yaw: number, t: number, phase: number, speed: number, scale = 1) {
    const amp = Math.min(1, speed * 3) * 0.6
    const s = Math.sin(t * (6 + speed * 8) + phase)
    this.set(i, x, y + Math.abs(s) * 0.008 * amp, z, yaw, s * amp, scale)
  }

  /** seated on a bench whose seat is at `seatY` */
  sit(i: number, x: number, seatY: number, z: number, yaw: number, t = 0, phase = 0) {
    const h = this.heights[i] ?? 1
    const talk = Math.sin(t * 1.3 + phase) > 0.6 ? Math.sin(t * 6 + phase) * 0.25 : 0
    this.set(i, x, seatY - 0.155 * h, z, yaw, 0, 1, { legL: -1.3, legR: -1.25, armL: -0.45 + talk, armR: -0.35 })
  }

  /** standing and chatting: small weight shifts + hand gestures */
  chat(i: number, x: number, y: number, z: number, yaw: number, t: number, phase: number) {
    const g = Math.sin(t * 2.2 + phase)
    const talking = Math.sin(t * 0.7 + phase * 2) > 0
    this.set(i, x, y + Math.max(0, Math.sin(t * 0.9 + phase)) * 0.004, z, yaw + Math.sin(t * 0.4 + phase) * 0.2, 0, 1, {
      legL: 0.04, legR: -0.04,
      armL: talking ? -0.7 + g * 0.35 : 0.08,
      armR: talking ? 0.05 : -0.5 + g * 0.2,
    })
  }

  hide(i: number) {
    this.set(i, 0, -10, 0, 0, 0, 0.0001)
  }

  commit() {
    for (const p of this.parts) p.instanceMatrix.needsUpdate = true
  }
}

// ---------------------------------------------------------------------------
// vehicles (forward = +x)
// ---------------------------------------------------------------------------

export type VehicleType = 'sedan' | 'hatch' | 'taxi' | 'police' | 'bus' | 'van' | 'moto'

/** tapered cabin box: top narrower than bottom */
function cabinGeo(w: number, h: number, d: number, taper: number) {
  const g = new THREE.BoxGeometry(w, h, d)
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) > 0) {
      pos.setX(i, pos.getX(i) * (1 - taper))
      pos.setZ(i, pos.getZ(i) * (1 - taper * 0.4))
    }
  }
  g.computeVertexNormals()
  return g
}

// shared vehicle materials: blinkers swap between on/off, beams fade with the night
let vehicleMats: { blinkOn: THREE.MeshStandardMaterial, blinkOff: THREE.MeshStandardMaterial, beam: THREE.MeshBasicMaterial } | null = null
function vehicleMaterials() {
  if (!vehicleMats) {
    const { c, g } = canvas(64, 128)
    const grd = g.createRadialGradient(32, 8, 2, 32, 40, 90)
    grd.addColorStop(0, 'rgba(255,240,200,0.95)')
    grd.addColorStop(0.45, 'rgba(255,230,180,0.35)')
    grd.addColorStop(1, 'rgba(255,220,160,0)')
    g.fillStyle = grd
    g.fillRect(0, 0, 64, 128)
    vehicleMats = {
      blinkOn: glowMat('f59e0b', 3.2),
      blinkOff: mat('78350f', { rough: 0.4 }),
      beam: new THREE.MeshBasicMaterial({
        map: tex(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0,
        polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12,
      }),
    }
  }
  return vehicleMats
}

/** once per frame: headlight pools on the road fade in at night */
export function updateVehicleShared(env: CityEnv) {
  const m = vehicleMaterials()
  m.beam.opacity = THREE.MathUtils.clamp((env.night - 0.25) / 0.5, 0, 1) * 0.55 * (env.glow ?? 1)
}

/**
 * Vehicle model. Static parts are baked into a few vertex-coloured meshes.
 * `spin` keeps wheels as separate meshes so they can rotate (close-up views).
 * Extras: number plates, side mirrors, blinkers (animated), a headlight pool
 * projected on the road at night, and body pitch/roll driven by animateVehicle.
 */
export function makeVehicle(type: VehicleType, color: string, opts: { spin?: boolean } = {}) {
  const g = new THREE.Group()
  g.rotation.order = 'YXZ' // heading, then roll, then pitch (local)
  const vm = vehicleMaterials()
  const paint = mat(color, { rough: 0.3, metal: 0.55 })
  const glass = mat('0f172a', { rough: 0.1, metal: 0.8 })
  const tire = mat('0b0b0f', { rough: 0.95 })
  const rim = mat('cbd5e1', { rough: 0.3, metal: 0.8 })
  const trimM = mat('1f2937', { rough: 0.6 })
  const plate = mat('f8fafc', { rough: 0.5 })
  const head = glowMat('fff4d0', 0.2)
  const tail = glowMat('ef4444', 0.6)
  let len = 0.62
  let wid = 0.3
  let lightY = 0.16

  const wheels: THREE.Object3D[] = []
  const addWheel = (x: number, z: number, r: number, width = 0.05) => {
    const wg = new THREE.Group()
    wg.position.set(x, r, z)
    const w = cyl(r, r, width, tire, 12)
    w.rotation.x = Math.PI / 2
    wg.add(w)
    const h = cyl(r * 0.55, r * 0.55, width + 0.004, rim, 8)
    h.rotation.x = Math.PI / 2
    wg.add(h)
    g.add(wg)
    wheels.push(wg)
    if (opts.spin) markDyn(wg)
  }
  const addWheels = (xs: number[], z: number, r: number) => {
    for (const x of xs) for (const side of [1, -1]) addWheel(x, side * z, r)
  }
  const sirens: THREE.MeshStandardMaterial[] = []

  if (type === 'bus') {
    len = 1.36
    wid = 0.36
    lightY = 0.15
    const busPaint = mat(color, { rough: 0.45, metal: 0.2 })
    g.add(box(len, 0.34, wid, busPaint, 0, 0.26, 0))
    g.add(box(len - 0.02, 0.03, wid - 0.02, mat('e2e8f0'), 0, 0.445, 0))
    g.add(box(0.3, 0.05, 0.22, mat('94a3b8', { metal: 0.5 }), -0.3, 0.485, 0))
    for (const s of [1, -1]) g.add(box(len * 0.84, 0.12, 0.01, glass, -0.05, 0.33, s * (wid / 2 + 0.006), false))
    g.add(box(0.01, 0.17, wid * 0.86, glass, len / 2 + 0.006, 0.32, 0, false))
    g.add(box(0.012, 0.045, wid * 0.7, glowMat('f59e0b', 0.8), len / 2 + 0.014, 0.415, 0, false))
    for (const s of [1, -1]) g.add(box(len * 0.9, 0.03, 0.01, mat('ffffff'), 0, 0.2, s * (wid / 2 + 0.006), false))
    // doors on the kerb side (right-hand = +z when facing +x)
    for (const x of [len * 0.36, -len * 0.05]) g.add(box(0.16, 0.26, 0.012, mat('1e293b'), x, 0.24, wid / 2 + 0.012, false))
    addWheels([len * 0.32, -len * 0.3], wid / 2 - 0.02, 0.075)
    for (const s of [1, -1]) g.add(box(0.01, 0.035, 0.05, head, len / 2 + 0.006, 0.15, s * 0.12, false))
    for (const s of [1, -1]) g.add(box(0.01, 0.04, 0.05, tail, -len / 2 - 0.006, 0.16, s * 0.13, false))
  }
  else if (type === 'van') {
    len = 0.72
    wid = 0.32
    g.add(box(len, 0.3, wid, paint, 0, 0.24, 0))
    g.add(box(0.14, 0.14, wid + 0.01, glass, len / 2 - 0.1, 0.31, 0, false))
    g.add(box(len + 0.02, 0.05, wid - 0.02, trimM, 0, 0.1, 0, false))
    // roof rack + side stripe
    g.add(box(len * 0.6, 0.02, wid * 0.8, trimM, -0.08, 0.4, 0, false))
    for (const s of [1, -1]) g.add(box(len * 0.7, 0.04, 0.006, mat('f8fafc'), -0.05, 0.22, s * (wid / 2 + 0.004), false))
    addWheels([0.22, -0.22], wid / 2, 0.065)
    for (const s of [1, -1]) g.add(box(0.01, 0.035, 0.05, head, len / 2 + 0.006, 0.16, s * 0.1, false))
    for (const s of [1, -1]) g.add(box(0.01, 0.04, 0.05, tail, -len / 2 - 0.006, 0.18, s * 0.11, false))
  }
  else if (type === 'moto') {
    len = 0.46
    wid = 0.14
    lightY = 0.22
    const white = mat('f8fafc', { rough: 0.35, metal: 0.4 })
    const blue = mat('1d4ed8', { rough: 0.35, metal: 0.4 })
    g.add(box(0.28, 0.07, 0.08, white, 0, 0.17, 0))
    g.add(box(0.12, 0.06, 0.09, blue, 0.07, 0.22, 0))
    g.add(box(0.15, 0.03, 0.08, trimM, -0.07, 0.225, 0))
    g.add(box(0.1, 0.07, 0.12, white, -0.17, 0.2, 0))
    g.add(box(0.02, 0.12, 0.02, trimM, 0.15, 0.22, 0))
    g.add(box(0.02, 0.02, 0.2, trimM, 0.15, 0.29, 0))
    g.add(box(0.03, 0.08, 0.1, mat('93c5fd', { rough: 0.1 }), 0.17, 0.3, 0, false))
    addWheel(0.16, 0, 0.075, 0.035)
    addWheel(-0.16, 0, 0.075, 0.035)
    g.add(box(0.012, 0.03, 0.04, head, 0.19, 0.22, 0, false))
    g.add(box(0.012, 0.03, 0.05, tail, -0.226, 0.2, 0, false))
    const red = glowMat('ef4444', 0.3)
    const bl = glowMat('3b82f6', 0.3)
    g.add(box(0.03, 0.03, 0.03, red, -0.19, 0.27, 0.04, false))
    g.add(box(0.03, 0.03, 0.03, bl, -0.19, 0.27, -0.04, false))
    sirens.push(red, bl)
  }
  else {
    len = type === 'hatch' ? 0.52 : 0.62
    g.add(box(len, 0.12, wid, paint, 0, 0.14, 0))
    g.add(box(len + 0.02, 0.05, wid - 0.02, trimM, 0, 0.095, 0, false))
    // side skirts + door seams
    for (const s of [1, -1]) {
      g.add(box(len * 0.62, 0.012, 0.006, trimM, 0, 0.1, s * (wid / 2 + 0.003), false))
      g.add(box(0.006, 0.1, 0.006, trimM, 0.02, 0.15, s * (wid / 2 + 0.003), false))
    }
    const cab = new THREE.Mesh(geo(`cab${type}`, () => cabinGeo(len * (type === 'hatch' ? 0.62 : 0.55), 0.12, wid * 0.94, 0.28)), paint)
    cab.position.set(type === 'hatch' ? -0.03 : -0.04, 0.26, 0)
    cab.castShadow = true
    g.add(cab)
    const win = new THREE.Mesh(geo(`win${type}`, () => cabinGeo(len * (type === 'hatch' ? 0.64 : 0.57), 0.09, wid * 0.96, 0.3)), glass)
    win.position.copy(cab.position)
    win.position.y += 0.006
    g.add(win)
    for (const s of [1, -1]) g.add(box(0.02, 0.02, 0.03, paint, 0.1, 0.235, s * (wid / 2 + 0.015), false))
    addWheels([len * 0.3, -len * 0.3], wid / 2, 0.06)
    for (const s of [1, -1]) g.add(box(0.012, 0.03, 0.06, head, len / 2 + 0.006, 0.16, s * 0.09, false))
    for (const s of [1, -1]) g.add(box(0.012, 0.03, 0.06, tail, -len / 2 - 0.006, 0.16, s * 0.1, false))
    if (type === 'taxi') {
      g.add(box(0.1, 0.04, 0.05, glowMat('fde047', 0.6), -0.04, 0.35, 0, false))
      for (const s of [1, -1]) g.add(box(len * 0.98, 0.02, 0.006, mat('111827'), 0, 0.17, s * (wid / 2 + 0.004), false))
    }
    if (type === 'police') {
      const red = glowMat('ef4444', 0.3)
      const blue = glowMat('3b82f6', 0.3)
      g.add(box(0.05, 0.035, 0.08, red, -0.04, 0.345, 0.05, false))
      g.add(box(0.05, 0.035, 0.08, blue, -0.04, 0.345, -0.05, false))
      for (const s of [1, -1]) g.add(box(len * 0.5, 0.04, 0.006, mat('1e3a8a'), 0, 0.15, s * (wid / 2 + 0.004), false))
      sirens.push(red, blue)
    }
  }
  // number plates front & back
  if (type !== 'moto') {
    g.add(box(0.008, 0.028, 0.08, plate, len / 2 + 0.012, 0.11, 0, false))
    g.add(box(0.008, 0.028, 0.08, plate, -len / 2 - 0.012, 0.12, 0, false))
  }
  // blinkers (left = −z, right = +z when facing +x), swapped on/off at runtime
  // one mesh per side (front + rear lamps merged) → 2 draw calls per vehicle
  const bz = wid / 2 - 0.025
  const sideGeo = (z: number) => mergeGeometries([
    new THREE.BoxGeometry(0.012, 0.022, 0.03).translate(len / 2 + 0.006, lightY + 0.03, z),
    new THREE.BoxGeometry(0.012, 0.022, 0.03).translate(-len / 2 - 0.006, lightY + 0.03, z),
  ])!
  const blinkL = markDyn(new THREE.Mesh(sideGeo(-bz), vm.blinkOff))
  const blinkR = markDyn(new THREE.Mesh(sideGeo(bz), vm.blinkOff))
  g.add(blinkL, blinkR)
  // headlight pool on the road (additive, fades in at night)
  const beam = markDyn(new THREE.Mesh(geo('beamPlane', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), vm.beam))
  beam.scale.set(type === 'bus' ? 1.1 : 0.9, 1, type === 'bus' ? 0.55 : 0.45)
  beam.position.set(len / 2 + 0.5, 0.012, 0)
  beam.renderOrder = 2
  g.add(beam)

  trimShadows(g, 0.2)
  g.add(bakeStatic(g, { coarse: true }))
  g.userData.len = len
  g.userData.wid = wid
  g.userData.wheels = opts.spin ? wheels : []
  g.userData.lights = { head, tail }
  g.userData.blinkers = { left: [blinkL], right: [blinkR] }
  g.userData.motion = { pitch: 0, roll: 0 }
  if (sirens.length) g.userData.sirens = sirens
  return g
}

/**
 * Per-frame vehicle animation: wheels, head/brake lights, sirens, blinkers
 * (`blink` −1 left / +1 right), and body pitch (accel/brake) + roll (turns).
 */
export function animateVehicle(g: THREE.Object3D, env: CityEnv, speed: number, braking: boolean, extra: { accel?: number, turn?: number, blink?: -1 | 0 | 1 } = {}) {
  const wheels = g.userData.wheels as THREE.Object3D[]
  for (const w of wheels) w.rotation.z -= speed * env.dt * 14
  const l = g.userData.lights as { head: THREE.MeshStandardMaterial, tail: THREE.MeshStandardMaterial }
  l.head.emissiveIntensity = 0.2 + env.night * 2.4
  l.tail.emissiveIntensity = (braking ? 2.4 : 0.4) + env.night * 0.8
  const sirens = g.userData.sirens as THREE.MeshStandardMaterial[] | undefined
  if (sirens) {
    const on = g.userData.siren as boolean
    const f = Math.sin(env.t * 16) > 0
    sirens[0]!.emissiveIntensity = on ? (f ? 3.5 : 0.1) : 0.25
    sirens[1]!.emissiveIntensity = on ? (f ? 0.1 : 3.5) : 0.25
  }
  const vm = vehicleMaterials()
  const blink = g.userData.blinkers as { left: THREE.Mesh[], right: THREE.Mesh[] } | undefined
  if (blink) {
    const phase = Math.sin(env.t * 9) > 0
    for (const m of blink.left) m.material = extra.blink === -1 && phase ? vm.blinkOn : vm.blinkOff
    for (const m of blink.right) m.material = extra.blink === 1 && phase ? vm.blinkOn : vm.blinkOff
  }
  const d = g.userData.motion as { pitch: number, roll: number } | undefined
  if (d) {
    const tp = THREE.MathUtils.clamp((extra.accel ?? 0) * 0.02, -0.045, 0.03)
    const tr = THREE.MathUtils.clamp(-(extra.turn ?? 0) * speed * 0.035, -0.05, 0.05)
    const k = Math.min(1, env.dt * 6)
    d.pitch += (tp - d.pitch) * k
    d.roll += (tr - d.roll) * k
    g.rotation.z = d.pitch
    g.rotation.x = d.roll
  }
}

// ---------------------------------------------------------------------------
// nature & street furniture
// ---------------------------------------------------------------------------

const LEAVES = ['3e7c4f', '4a8f3c', '2f6b45', '5b9a45', '6b8e23']
const LEAVES_LIGHT = ['5f9f55', '6fae4d', '4f8a5f', '7cb35c', '88a83a']

/**
 * Tree: pine, blossom or round canopy (two-tone blobs, a branch fork).
 * Leaves sway in the wind; a soft contact shadow sits under the crown.
 */
export function makeTree(rand: () => number, scale = 1) {
  const g = new THREE.Group()
  const kind = rand()
  const trunk = mat(rand() < 0.5 ? '6b4a2f' : '5a3d27', { rough: 1 })
  g.add(aoDecal(0.95, 0.95, false, 0.003))
  if (kind < 0.22) {
    g.add(cyl(0.035, 0.05, 0.3, trunk, 6, 0, 0.15, 0))
    const dark = leafMat(LEAVES[2]!)
    const light = leafMat('3f7f55')
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Mesh(geo(`pine${i}`, () => new THREE.ConeGeometry(0.28 - i * 0.07, 0.34, 9)), i % 2 ? light : dark)
      c.position.y = 0.36 + i * 0.2
      c.rotation.y = rand() * Math.PI
      c.castShadow = true
      g.add(c)
    }
  }
  else if (kind < 0.33) {
    // blossom tree
    g.add(cyl(0.04, 0.06, 0.45, trunk, 6, 0, 0.22, 0))
    const pink = rand() < 0.5
    const a = leafMat(pink ? 'f9a8d4' : 'fde68a')
    const b = leafMat(pink ? 'f472b6' : 'fcd34d')
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(geo('blob', () => new THREE.IcosahedronGeometry(0.22, 1)), i % 2 ? b : a)
      m.position.set((rand() - 0.5) * 0.24, 0.55 + rand() * 0.2, (rand() - 0.5) * 0.24)
      m.scale.setScalar(0.6 + rand() * 0.4)
      m.castShadow = true
      g.add(m)
    }
  }
  else {
    g.add(cyl(0.04, 0.06, 0.45, trunk, 6, 0, 0.22, 0))
    // a branch fork
    const br = cyl(0.018, 0.026, 0.22, trunk, 5, 0.06, 0.42, 0)
    br.rotation.z = -0.7
    g.add(br)
    const k = Math.floor(rand() * LEAVES.length)
    const dark = leafMat(LEAVES[k]!)
    const light = leafMat(LEAVES_LIGHT[k]!)
    const blobs = 3 + Math.floor(rand() * 3)
    for (let i = 0; i < blobs; i++) {
      const top = i === blobs - 1
      const m = new THREE.Mesh(geo('blob', () => new THREE.IcosahedronGeometry(0.22, 1)), top || i % 3 === 1 ? light : dark)
      m.position.set((rand() - 0.5) * 0.26, (top ? 0.72 : 0.52) + rand() * 0.16, (rand() - 0.5) * 0.26)
      m.scale.setScalar((top ? 0.7 : 0.8) + rand() * 0.45)
      m.castShadow = true
      g.add(m)
    }
  }
  g.scale.setScalar(scale)
  g.rotation.y = rand() * Math.PI * 2
  return g
}

/** street tree in a square pit with a metal grate */
export function makeStreetTree(rand: () => number) {
  const g = new THREE.Group()
  g.add(box(0.3, 0.02, 0.3, mat('3f3f46', { metal: 0.6, rough: 0.5 }), 0, 0.01, 0, false))
  g.add(makeTree(rand, 0.72))
  return g
}

export function makeBush(rand: () => number) {
  const m = new THREE.Mesh(geo('bush', () => new THREE.IcosahedronGeometry(0.1, 1)), leafMat(LEAVES[Math.floor(rand() * LEAVES.length)]!))
  m.scale.set(1 + rand(), 0.8, 1 + rand() * 0.5)
  m.position.y = 0.07
  m.castShadow = true
  return m
}

export function makeFlowerBed(w: number, d: number, rand: () => number) {
  const g = new THREE.Group()
  g.add(box(w + 0.04, 0.05, d + 0.04, mat('a8a29e'), 0, 0.025, 0, false))
  g.add(box(w, 0.06, d, mat('5b4332'), 0, 0.035, 0, false))
  const cols = ['f43f5e', 'facc15', 'a855f7', 'fb923c', 'f8fafc']
  const n = Math.floor(w * d * 60)
  for (let i = 0; i < n; i++) {
    const f = sphere(0.018, mat(cols[Math.floor(rand() * cols.length)]!), (rand() - 0.5) * w * 0.9, 0.085, (rand() - 0.5) * d * 0.9, 6)
    f.castShadow = false
    g.add(f)
  }
  return g
}

export function makeBin() {
  const g = new THREE.Group()
  g.add(cyl(0.045, 0.04, 0.13, mat('166534', { rough: 0.6 }), 10, 0, 0.065, 0))
  g.add(cyl(0.05, 0.05, 0.015, mat('14532d'), 10, 0, 0.1375, 0))
  return g
}

export function makeHydrant() {
  const g = new THREE.Group()
  const red = mat('dc2626', { rough: 0.5 })
  g.add(cyl(0.028, 0.032, 0.1, red, 8, 0, 0.05, 0))
  g.add(sphere(0.03, red, 0, 0.105, 0, 8))
  const nozzle = cyl(0.012, 0.012, 0.08, red, 6, 0, 0.07, 0)
  nozzle.rotation.z = Math.PI / 2
  g.add(nozzle)
  return g
}

export function makeBikeRack(rand: () => number) {
  const g = new THREE.Group()
  const metal = mat('9ca3af', { metal: 0.7, rough: 0.3 })
  for (let i = 0; i < 3; i++) {
    const hoop = new THREE.Mesh(geo('hoop', () => new THREE.TorusGeometry(0.06, 0.008, 5, 10, Math.PI)), metal)
    hoop.position.set(i * 0.12 - 0.12, 0.01, 0)
    hoop.rotation.y = Math.PI / 2
    g.add(hoop)
  }
  if (rand() < 0.7) {
    const frame = mat(['ef4444', '0ea5e9', '10b981'][Math.floor(rand() * 3)]!)
    const wheel = mat('111827')
    for (const z of [0.08, -0.08]) {
      const w = new THREE.Mesh(geo('bikeWheel', () => new THREE.TorusGeometry(0.045, 0.006, 5, 14)), wheel)
      w.position.set(0.12, 0.05, z)
      w.rotation.y = Math.PI / 2
      g.add(w)
    }
    g.add(box(0.008, 0.008, 0.16, frame, 0.12, 0.08, 0, false))
  }
  return g
}

let glowTex: THREE.Texture | null = null
function lampGlowTexture() {
  if (glowTex) return glowTex
  const { c, g } = canvas(128, 128)
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grd.addColorStop(0, 'rgba(255,210,140,0.9)')
  grd.addColorStop(0.5, 'rgba(255,180,90,0.25)')
  grd.addColorStop(1, 'rgba(255,160,60,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, 128, 128)
  glowTex = tex(c)
  return glowTex
}

let lampMats: { bulb: THREE.MeshStandardMaterial, pool: THREE.MeshBasicMaterial } | null = null
function lampMaterials() {
  if (!lampMats) {
    lampMats = {
      bulb: glowMat('ffe7b3', 0.05),
      pool: new THREE.MeshBasicMaterial({
        map: lampGlowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0,
        polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -16,
      }),
    }
  }
  return lampMats
}

/** night glow for every street lamp (materials are shared, call once per frame) */
export function updateLamps(env: CityEnv) {
  const m = lampMaterials()
  const n = THREE.MathUtils.clamp((env.night - 0.25) / 0.6, 0, 1)
  const glow = env.glow ?? 1
  m.bulb.emissiveIntensity = 0.05 + n * 3 * glow
  m.pool.opacity = n * 0.85 * glow
}

/** street lamp; `arm` points toward +x. Static: safe to bake. */
export function makeLamp() {
  const g = new THREE.Group()
  const metal = mat('2c3038', { rough: 0.5, metal: 0.6 })
  const { bulb, pool: poolM } = lampMaterials()
  g.add(cyl(0.05, 0.06, 0.08, metal, 8, 0, 0.04, 0))
  g.add(cyl(0.02, 0.028, 1.3, metal, 8, 0, 0.69, 0))
  g.add(box(0.34, 0.025, 0.025, metal, 0.16, 1.33, 0))
  g.add(box(0.14, 0.04, 0.09, metal, 0.32, 1.31, 0))
  g.add(box(0.11, 0.015, 0.07, bulb, 0.32, 1.283, 0, false))
  const pool = new THREE.Mesh(geo('lampPool', () => new THREE.PlaneGeometry(1.6, 1.6)), poolM)
  pool.rotation.x = -Math.PI / 2
  pool.position.set(0.32, 0.004, 0)
  pool.renderOrder = 2
  g.add(pool)
  return g
}

export type LightState = 'green' | 'yellow' | 'red'

export interface SignalMats { r: THREE.MeshStandardMaterial, y: THREE.MeshStandardMaterial, g: THREE.MeshStandardMaterial }

export function makeSignalMats(): SignalMats {
  return { r: glowMat('ef4444', 0.1), y: glowMat('f59e0b', 0.1), g: glowMat('22c55e', 0.1) }
}

export function setSignal(m: SignalMats, s: LightState) {
  m.r.emissiveIntensity = s === 'red' ? 3 : 0.08
  m.y.emissiveIntensity = s === 'yellow' ? 3 : 0.08
  m.g.emissiveIntensity = s === 'green' ? 3 : 0.08
}

/** traffic light pole; lamps face ±z. Materials passed in so poles can share state. */
export function makeTrafficLight(m: SignalMats) {
  const g = new THREE.Group()
  const metal = mat('1f2937', { rough: 0.5, metal: 0.5 })
  g.add(cyl(0.02, 0.025, 0.9, metal, 8, 0, 0.45, 0))
  g.add(box(0.08, 0.22, 0.07, mat('111827'), 0, 0.98, 0))
  for (const side of [1, -1]) {
    g.add(box(0.07, 0.012, 0.02, mat('111827'), 0, 1.075, side * 0.045, false))
    g.add(sphere(0.022, m.r, 0, 1.05, side * 0.038, 8))
    g.add(sphere(0.022, m.y, 0, 0.98, side * 0.038, 8))
    g.add(sphere(0.022, m.g, 0, 0.91, side * 0.038, 8))
  }
  return g
}

function isDyn(o: THREE.Object3D, root: THREE.Object3D) {
  let p: THREE.Object3D | null = o
  while (p && p !== root) {
    if (p.userData.dyn) return true
    p = p.parent
  }
  return false
}

/**
 * Merge every static mesh under `root` into one mesh per material (in the
 * root's space). Meshes with material arrays, instanced meshes and anything
 * under a `markDyn` ancestor are left untouched. Huge draw-call saver.
 * - plain materials are merged by colour into vertex-coloured buckets
 * - foliage goes to a wind-swaying vertex-coloured bucket
 * - `userData.worldUV` materials get planar world-space UVs (seamless ground)
 */
export function bakeStatic(root: THREE.Object3D, opts: { coarse?: boolean } = {}) {
  root.updateMatrixWorld(true)
  const inv = root.matrixWorld.clone().invert()
  const buckets = new Map<THREE.Material, { geos: THREE.BufferGeometry[], shadow: boolean }>()
  const drop: THREE.Mesh[] = []
  const rel = new THREE.Matrix4()
  const col = new THREE.Color()
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material) || !m.visible || isDyn(m, root)) return
    let gg = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()
    for (const name of Object.keys(gg.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') gg.deleteAttribute(name)
    }
    gg.morphAttributes = {}
    if (!gg.attributes.uv) gg.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(gg.attributes.position!.count * 2), 2))
    if (!gg.attributes.normal) gg.computeVertexNormals()
    gg = gg.applyMatrix4(rel.multiplyMatrices(inv, m.matrixWorld))
    const src = m.material
    let target: THREE.Material = src
    const foliage = !!src.userData.foliage
    if (foliage || isPlain(src)) {
      const s = src as THREE.MeshStandardMaterial
      const r = s.roughness
      const mt = s.metalness
      target = foliage
        ? vcMat(0.9, 0, true)
        : opts.coarse
          ? vcMat(r < 0.6 ? 0.3 : 0.9, mt > 0.3 ? 0.6 : 0)
          : vcMat(Math.max(0.1, Math.round(r * 4) / 4), Math.round(mt * 2) / 2)
      col.copy(s.color)
      const n = gg.attributes.position!.count
      const arr = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) {
        arr[i * 3] = col.r
        arr[i * 3 + 1] = col.g
        arr[i * 3 + 2] = col.b
      }
      gg.setAttribute('color', new THREE.BufferAttribute(arr, 3))
    }
    const wuv = src.userData.worldUV as number | undefined
    if (wuv) {
      const p = gg.attributes.position as THREE.BufferAttribute
      const uv = gg.attributes.uv as THREE.BufferAttribute
      for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * wuv, p.getZ(i) * wuv)
      uv.needsUpdate = true
    }
    const b = buckets.get(target) ?? { geos: [], shadow: false }
    b.geos.push(gg)
    b.shadow ||= m.castShadow
    buckets.set(target, b)
    drop.push(m)
  })
  for (const m of drop) m.parent?.remove(m)
  const out = new THREE.Group()
  for (const [material, b] of buckets) {
    const merged = mergeGeometries(b.geos, false)
    b.geos.forEach(x => x.dispose())
    if (!merged) continue
    const mesh = new THREE.Mesh(merged, material)
    mesh.castShadow = b.shadow
    mesh.receiveShadow = true
    mesh.renderOrder = material.transparent ? 2 : 0
    out.add(mesh)
  }
  // collapse the static insides of animated groups too (in their own space)
  const dynGroups: THREE.Object3D[] = []
  root.traverse((o) => {
    if (o !== root && o.userData.dyn && !(o as THREE.Mesh).isMesh && !o.userData.baked) dynGroups.push(o)
  })
  for (const d of dynGroups) {
    if (d.userData.baked) continue
    d.userData.baked = true
    d.add(bakeStatic(d, opts))
  }
  return out
}

export function makeBench() {
  const g = new THREE.Group()
  const wood = mat('92400e', { rough: 0.9 })
  const metal = mat('374151', { metal: 0.5, rough: 0.5 })
  g.add(box(0.4, 0.025, 0.1, wood, 0, 0.1, 0))
  g.add(box(0.4, 0.08, 0.02, wood, 0, 0.16, -0.05))
  g.add(box(0.02, 0.1, 0.1, metal, 0.17, 0.05, 0))
  g.add(box(0.02, 0.1, 0.1, metal, -0.17, 0.05, 0))
  return g
}

/**
 * Bus shelter with bench, "BUS" sign pole and a live LED panel.
 * Open side faces +z. Returns the group + per-frame updater.
 */
export function makeBusStop(label = 'L1 · L4 · L11', accent = '0ea5e9') {
  const g = new THREE.Group()
  const metal = mat('334155', { metal: 0.6, rough: 0.4 })
  const glassM = new THREE.MeshStandardMaterial({ color: 0xbfe3ff, transparent: true, opacity: 0.35, roughness: 0.1 })
  g.add(box(1.0, 0.03, 0.36, mat(accent), 0, 0.52, 0))
  g.add(box(0.03, 0.52, 0.03, metal, 0.48, 0.26, -0.16))
  g.add(box(0.03, 0.52, 0.03, metal, -0.48, 0.26, -0.16))
  g.add(box(0.96, 0.42, 0.01, glassM, 0, 0.29, -0.175, false))
  g.add(box(0.01, 0.42, 0.3, glassM, 0.475, 0.29, -0.02, false))
  const bench = makeBench()
  bench.position.set(0, 0, -0.08)
  g.add(bench)
  // advert panel on the side
  g.add(box(0.012, 0.36, 0.26, mat('f8fafc', { emissive: 'fef3c7', ei: 0.4 }), -0.475, 0.28, -0.02, false))
  g.add(cyl(0.012, 0.012, 0.8, metal, 6, 0.6, 0.4, 0.05))
  const { c, g: cx } = canvas(128, 128)
  cx.fillStyle = '#' + accent
  cx.beginPath()
  cx.arc(64, 64, 62, 0, Math.PI * 2)
  cx.fill()
  cx.fillStyle = '#fff'
  cx.font = '900 56px system-ui'
  cx.textAlign = 'center'
  cx.textBaseline = 'middle'
  cx.fillText('BUS', 64, 68)
  const signT = tex(c)
  const signM = new THREE.MeshStandardMaterial({ map: signT, emissiveMap: signT, emissive: 0xffffff, emissiveIntensity: 0.3, side: THREE.DoubleSide })
  const sign = new THREE.Mesh(geo('stopSign', () => new THREE.CircleGeometry(0.1, 20)), signM)
  sign.position.set(0.6, 0.78, 0.064)
  g.add(sign)
  const led = canvas(256, 64)
  const ledTex = tex(led.c)
  const ledM = new THREE.MeshStandardMaterial({ color: 0x000000, emissiveMap: ledTex, emissive: 0xffffff, emissiveIntensity: 1.2 })
  const panel = new THREE.Mesh(geo('stopLed', () => new THREE.PlaneGeometry(0.46, 0.11)), ledM)
  panel.position.set(-0.2, 0.44, -0.168)
  g.add(panel)
  let last = -1
  const lines = label.split(' · ')
  const update = (env: CityEnv) => {
    const sec = Math.floor(env.t)
    if (sec === last) return
    last = sec
    led.g.fillStyle = '#000'
    led.g.fillRect(0, 0, 256, 64)
    led.g.fillStyle = '#fbbf24'
    led.g.font = 'bold 28px monospace'
    const mins = 1 + (Math.floor(env.t / 20) % 6)
    led.g.fillText(`${lines[Math.floor(env.t / 5) % lines.length]}  ${mins} min`, 10, 42)
    ledTex.needsUpdate = true
  }
  return { group: g, update }
}

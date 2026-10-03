/**
 * Project buildings: architecture per style + an animated "specialty" that
 * shows what each project does. Local space: front faces +z, ground at y = 0.
 *
 * Anti-flicker rules used throughout:
 * - planes attached to walls sit ≥ 0.02 in front of them and use polygonOffset
 * - boxes never share a face plane with the wall they are attached to
 * Static parts are baked at the end (one draw call per material); everything
 * animated is tagged with `markDyn`.
 */
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { CityProject } from './cityData'
import { glyphs } from '../glyphs'
import {
  aoDecal, bakeStatic, box, canvas, cyl, drawGlyph, facadeMaterials, geo, glowMat, makeBush, markDyn,
  mat, poseSeated, roundRect, seeded, signTexture, sphere, tex, trimShadows, waterMat, type CityEnv,
} from './kit'

export interface ProjectBuilding {
  group: THREE.Group
  project: CityProject
  /** local rooftop point where the map pin hangs */
  anchor: THREE.Vector3
  /** local point in front of the door, on the pavement */
  entrance: THREE.Vector3
  update: (env: CityEnv) => void
  /** buses around the city carry pins while this is selected (bus project) */
  showsBusPins: boolean
  /**
   * knobs the city can poke: `speaking` (Alexa speaker), `focus` (0..1 — how
   * much this building is the hero of the view; unset = 1. Lower values dim
   * its facade/window glow and pause effects that leave the building)
   */
  state: Record<string, unknown>
}

type Updater = (env: CityEnv) => void
const G = glyphs as Record<string, string[]>

/**
 * A person that lives in the shared instanced crowd but is placed in the
 * building's local space (guards, bellhop, residents…).
 */
function localPerson(g: THREE.Group, rand: () => number, style: { shirt?: string, pants?: string, hair?: string }) {
  let idx = -1
  const w = new THREE.Vector3()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  return {
    /** place at local (x,y,z) facing local yaw; `visible` false hides it */
    set(env: CityEnv, x: number, y: number, z: number, yaw: number, speed: number, phase = 0, visible = true) {
      if (!env.crowd) return
      if (idx < 0) idx = env.crowd.add(rand, style)
      if (!visible) {
        env.crowd.hide(idx)
        return
      }
      g.localToWorld(w.set(x, y, z))
      g.getWorldQuaternion(q)
      e.setFromQuaternion(q, 'YXZ')
      env.crowd.walk(idx, w.x, w.y, w.z, e.y + yaw, env.t, phase, speed)
    },
  }
}

/** material for planes stuck on walls: textured, self-lit, never z-fights */
function planeMat(t: THREE.Texture, ei = 0.25) {
  return new THREE.MeshStandardMaterial({
    map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: ei, roughness: 0.5,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  })
}

/** dynamic canvas screen helper */
function screen(w: number, h: number, pw: number, ph: number, draw: (g: CanvasRenderingContext2D, env: CityEnv) => void, every = 0.15, intensity = 1.4) {
  const cv = canvas(w, h)
  const t = tex(cv.c)
  const m = new THREE.MeshStandardMaterial({
    color: 0x000000, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: intensity, roughness: 0.4,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
  })
  m.userData.screen = intensity
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), m)
  let acc = every
  const update: Updater = (env) => {
    acc += env.dt
    if (acc < every) return
    acc = 0
    draw(cv.g, env)
    t.needsUpdate = true
  }
  return { mesh, update, material: m }
}

/** static screen drawn once */
function staticScreen(w: number, h: number, pw: number, ph: number, draw: (g: CanvasRenderingContext2D) => void, intensity = 1) {
  const s = screen(w, h, pw, ph, g => draw(g), 1e9, intensity)
  s.update({ dt: 2e9 } as CityEnv)
  return s.mesh
}

/** parapet: four trims around a flat roof, outset so they never share a wall plane */
function parapet(g: THREE.Group, w: number, d: number, y: number, m: THREE.Material, h = 0.08) {
  g.add(box(w + 0.06, h, 0.05, m, 0, y + h / 2, d / 2 + 0.005, false))
  g.add(box(w + 0.06, h, 0.05, m, 0, y + h / 2, -d / 2 - 0.005, false))
  g.add(box(0.05, h, d - 0.04, m, w / 2 + 0.005, y + h / 2, 0, false))
  g.add(box(0.05, h, d - 0.04, m, -w / 2 - 0.005, y + h / 2, 0, false))
}

// shared glow for door sconces, animated once per frame by the city
let sconce: THREE.MeshStandardMaterial | null = null
function sconceMat() {
  sconce ??= glowMat('ffe2a8', 0.1)
  return sconce
}
export function updateBuildingsShared(env: CityEnv) {
  if (sconce) sconce.emissiveIntensity = 0.1 + env.night * 2.4
}
export function clearBuildingCaches() {
  sconce = null
}

/** small canvas label texture: icon + text on a coloured plate */
function labelTexture(text: string, bg: string, icon?: string[], fg = '#ffffff') {
  const { c, g } = canvas(256, 96)
  g.fillStyle = '#' + bg
  g.fillRect(0, 0, 256, 96)
  g.fillStyle = 'rgba(255,255,255,0.18)'
  for (let x = 12; x < 256; x += 24) g.fillRect(x, 0, 3, 96)
  if (icon) drawGlyph(g, icon, 14, 20, 56, fg)
  g.fillStyle = fg
  let size = 30
  g.font = `800 ${size}px system-ui`
  const maxW = icon ? 170 : 230
  while (g.measureText(text).width > maxW && size > 14) {
    size -= 2
    g.font = `800 ${size}px system-ui`
  }
  g.textBaseline = 'middle'
  g.fillText(text, icon ? 80 : 14, 50)
  return tex(c)
}

export function buildProjectBuilding(p: CityProject, seed = 1): ProjectBuilding {
  const g = new THREE.Group()
  const rand = seeded(seed * 31 + p.id.length * 7)
  const updates: Updater[] = []
  const state: Record<string, unknown> = {}
  const focusOf = () => (state.focus as number | undefined) ?? 1
  const color = p.color
  const accent = p.accent
  const H = p.height
  const bodyAccent = mat(accent, { rough: 0.6 })
  const dark = mat('1f2937', { rough: 0.5, metal: 0.4 })
  const metal = mat('94a3b8', { rough: 0.35, metal: 0.8 })
  const glassM = mat('bfe3ff', { rough: 0.1, metal: 0.5, emissive: '94c9ff', ei: 0.15 })
  const trimM = mat('e5e7eb', { rough: 0.8 })
  const lit: THREE.MeshStandardMaterial[] = []

  let W = 1.9
  let D = 1.8
  if (p.style === 'house') {
    W = 1.7
    D = 1.5
  }
  if (p.style === 'stepped') D = 1.9
  if (p.style === 'phone') {
    W = 1.25
    D = 1.0
  }
  const wallColor = new THREE.Color('#' + color).lerp(new THREE.Color('#ffffff'), 0.4).getHexString()
  const massH = p.style === 'stepped' ? H * 0.5 : H
  const facadeStyle = p.style === 'house' ? 'residential' : p.style === 'bank' ? 'brick' : 'office'

  let roofY = massH
  let roofW = W
  let roofD = D
  let anchorY = roofY + 0.5
  let showsBusPins = false
  let signW = Math.min(W * 0.86, 1.5)
  let signY = Math.min(massH - 0.28, 1.3)
  let signZ = D / 2 + 0.035
  let flatRoof = true
  const refs: { door: THREE.Group | null } = { door: null }

  if (p.style !== 'phone') {
    const fm = facadeMaterials(wallColor, W, massH, D, seed * 13, accent, facadeStyle)
    lit.push(...fm.lit)
    const body = new THREE.Mesh(new THREE.BoxGeometry(W, massH, D), fm.arr)
    body.position.y = massH / 2
    body.castShadow = true
    body.receiveShadow = true
    g.add(body)
    // plinth, base course and corner quoins for depth
    g.add(box(W + 0.16, 0.08, D + 0.16, mat('cbd5e1'), 0, 0.04, 0, false))
    g.add(box(W + 0.03, 0.14, D + 0.03, mat('94a3b8', { rough: 0.9 }), 0, 0.15, 0, false))
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) g.add(box(0.07, massH - 0.25, 0.07, trimM, sx * (W / 2 + 0.005), massH / 2 + 0.1, sz * (D / 2 + 0.005), false))
    }
  }

  // ---------- entrance (door + frame + sconces + planters) ----------
  const addEntrance = (y0 = 0.08) => {
    if (p.style === 'store') {
      // store: full glass shopfront with a door in front of it
      g.add(box(W * 0.84, H * 0.44, 0.02, glassM, 0, y0 + H * 0.22, D / 2 + 0.012, false))
      g.add(box(W * 0.86, 0.04, 0.05, trimM, 0, y0 + H * 0.44 + 0.02, D / 2 + 0.025, false))
      g.add(box(0.3, 0.36, 0.02, dark, 0, y0 + 0.18, D / 2 + 0.04, false))
      g.add(box(0.02, 0.06, 0.012, mat('fbbf24', { metal: 0.8 }), 0.1, y0 + 0.18, D / 2 + 0.056, false))
      return
    }
    const door = new THREE.Group()
    door.position.set(-0.14, y0, D / 2 + 0.02)
    door.add(box(0.28, 0.36, 0.025, mat('3f2a1d', { rough: 0.7 }), 0.14, 0.18, 0, false))
    door.add(box(0.02, 0.05, 0.012, mat('fbbf24', { metal: 0.8 }), 0.24, 0.18, 0.018, false))
    g.add(door)
    refs.door = door
    // frame + transom
    g.add(box(0.36, 0.04, 0.05, trimM, 0, y0 + 0.39, D / 2 + 0.02, false))
    g.add(box(0.03, 0.4, 0.05, trimM, 0.165, y0 + 0.2, D / 2 + 0.02, false))
    g.add(box(0.03, 0.4, 0.05, trimM, -0.165, y0 + 0.2, D / 2 + 0.02, false))
    // sconces
    for (const x of [0.24, -0.24]) {
      g.add(box(0.03, 0.05, 0.03, dark, x, y0 + 0.34, D / 2 + 0.03, false))
      g.add(box(0.022, 0.03, 0.012, sconceMat(), x, y0 + 0.33, D / 2 + 0.05, false))
    }
    // steps
    g.add(box(0.44, 0.03, 0.12, mat('d1d5db'), 0, 0.095, D / 2 + 0.11, false))
  }
  const addPlanters = () => {
    for (const x of [W / 2 - 0.12, -W / 2 + 0.12]) {
      g.add(box(0.16, 0.1, 0.16, mat('78716c'), x, 0.13, D / 2 + 0.2))
      const b = makeBush(rand)
      b.position.set(x, 0.16, D / 2 + 0.2)
      b.scale.multiplyScalar(0.8)
      g.add(b)
    }
  }

  switch (p.style) {
    case 'tower': {
      const fm2 = facadeMaterials(wallColor, W * 0.78, H * 0.3, D * 0.78, seed * 17, accent)
      lit.push(...fm2.lit)
      const mid = new THREE.Mesh(new THREE.BoxGeometry(W * 0.78, H * 0.3, D * 0.78), fm2.arr)
      mid.position.y = H + H * 0.15
      mid.castShadow = true
      g.add(mid)
      g.add(box(W * 0.86, 0.06, D * 0.86, bodyAccent, 0, H + 0.03, 0))
      roofY = H * 1.3
      roofW = W * 0.78
      roofD = D * 0.78
      g.add(box(roofW + 0.06, 0.06, roofD + 0.06, bodyAccent, 0, roofY + 0.03, 0))
      roofY += 0.06
      parapet(g, roofW + 0.06, roofD + 0.06, roofY, trimM, 0.06)
      g.add(box(W * 0.62, 0.04, 0.45, bodyAccent, 0, 0.56, D / 2 + 0.23))
      g.add(cyl(0.015, 0.015, 0.5, metal, 6, W * 0.28, 0.31, D / 2 + 0.42))
      g.add(cyl(0.015, 0.015, 0.5, metal, 6, -W * 0.28, 0.31, D / 2 + 0.42))
      addEntrance()
      break
    }
    case 'stepped': {
      let y = massH
      let tw = W
      let td = D
      g.add(box(W + 0.06, 0.05, D + 0.06, bodyAccent, 0, y + 0.025, 0))
      y += 0.05
      for (let i = 0; i < 2; i++) {
        tw *= 0.74
        td *= 0.74
        const th = H * 0.25
        const f = facadeMaterials(wallColor, tw, th, td, seed * 19 + i, accent)
        lit.push(...f.lit)
        const tier = new THREE.Mesh(new THREE.BoxGeometry(tw, th, td), f.arr)
        tier.position.y = y + th / 2
        tier.castShadow = true
        g.add(tier)
        for (let k = 0; k < 4; k++) {
          const b = makeBush(rand)
          b.position.set((k - 1.5) * tw * 0.3, y, td / 2 + 0.12)
          g.add(b)
        }
        y += th
        g.add(box(tw + 0.05, 0.04, td + 0.05, bodyAccent, 0, y + 0.02, 0))
        y += 0.04
      }
      roofY = y
      roofW = tw
      roofD = td
      addEntrance()
      addPlanters()
      break
    }
    case 'blocky': {
      if (p.specialty === 'terminal') {
        for (let i = 0; i < 6; i++) g.add(box(0.05, H * 0.96, 0.14, bodyAccent, -W / 2 + 0.16 + i * ((W - 0.32) / 5), H / 2 + 0.02, D / 2 + 0.075))
        signZ = D / 2 + 0.17
        signY = 0.56
      }
      g.add(box(W + 0.06, 0.05, D + 0.06, mat('9ca3af'), 0, H + 0.025, 0))
      roofY = H + 0.05
      parapet(g, W + 0.06, D + 0.06, roofY, trimM)
      g.add(box(0.36, 0.2, 0.36, dark, W * 0.25, roofY + 0.1, -D * 0.25))
      g.add(box(0.2, 0.14, 0.2, metal, -W * 0.3, roofY + 0.07, -D * 0.3))
      addEntrance()
      break
    }
    case 'dome': {
      g.add(box(W + 0.06, 0.05, D + 0.06, bodyAccent, 0, H + 0.025, 0))
      roofY = H + 0.05
      const dome = new THREE.Mesh(new THREE.SphereGeometry(W * 0.34, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), mat(color, { rough: 0.25, metal: 0.4 }))
      dome.position.set(0, roofY, -D * 0.14)
      dome.castShadow = true
      g.add(dome)
      // dome ribs
      for (let i = 0; i < 8; i++) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(W * 0.345, 0.012, 4, 24, Math.PI), trimM)
        rib.position.set(0, roofY, -D * 0.14)
        rib.rotation.y = (i / 8) * Math.PI
        g.add(rib)
      }
      g.add(cyl(W * 0.37, W * 0.37, 0.08, glassM, 28, 0, roofY + 0.04, -D * 0.14))
      addEntrance()
      addPlanters()
      break
    }
    case 'factory': {
      g.add(box(W + 0.06, 0.05, D + 0.06, mat('a8a29e'), 0, H + 0.025, 0))
      roofY = H + 0.05
      for (let i = 0; i < 3; i++) {
        const tooth = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, D * 0.9, 3, 1), glassM)
        tooth.rotation.x = Math.PI / 2
        tooth.rotation.z = Math.PI / 2
        tooth.position.set(-W * 0.3 + i * W * 0.3, roofY + 0.12, 0)
        tooth.scale.set(0.6, 1, 1)
        g.add(tooth)
      }
      // loading dock
      g.add(box(0.6, 0.34, 0.03, mat('d4d4d8', { metal: 0.3 }), W * 0.3, 0.25, D / 2 + 0.02, false))
      for (let i = 0; i < 5; i++) g.add(box(0.58, 0.01, 0.012, mat('9ca3af'), W * 0.3, 0.12 + i * 0.06, D / 2 + 0.038, false))
      signY = Math.min(H - 0.35, 1.25)
      addEntrance()
      break
    }
    case 'house': {
      if (p.specialty === 'homelab') {
        // modern flat-roof house
        g.add(box(W + 0.24, 0.07, D + 0.24, mat('57534e'), 0, H + 0.035, 0))
        roofY = H + 0.07
        parapet(g, W + 0.24, D + 0.24, roofY, trimM, 0.1)
        // wooden cladding band
        g.add(box(W * 0.45, H * 0.8, 0.03, mat('a16207', { rough: 0.8 }), W * 0.26, H * 0.45 + 0.08, D / 2 + 0.018, false))
      }
      else {
        flatRoof = false
        const roof = new THREE.Mesh(new THREE.CylinderGeometry(D * 0.62, D * 0.62, W + 0.14, 3, 1), mat('b45309', { rough: 0.9 }))
        roof.rotation.z = Math.PI / 2
        roof.rotation.x = -Math.PI / 2
        roof.scale.set(1, 1, 0.62)
        roof.position.y = H + D * 0.2
        roof.castShadow = true
        g.add(roof)
        g.add(box(0.14, 0.4, 0.14, mat('7c2d12'), W * 0.28, H + 0.35, -D * 0.12))
        g.add(box(0.18, 0.04, 0.18, mat('57534e'), W * 0.28, H + 0.57, -D * 0.12))
        roofY = H + D * 0.2 + D * 0.62 * 0.62
      }
      // porch
      g.add(box(0.84, 0.04, 0.42, bodyAccent, 0, 0.56, D / 2 + 0.21))
      for (const x of [0.38, -0.38]) g.add(box(0.03, 0.48, 0.03, mat('f8fafc'), x, 0.32, D / 2 + 0.39))
      // window boxes with flowers
      for (const x of [-W * 0.3, W * 0.3]) {
        g.add(box(0.3, 0.05, 0.07, mat('7c2d12'), x, H * 0.52, D / 2 + 0.04, false))
        for (let k = 0; k < 4; k++) g.add(sphere(0.022, mat(['f43f5e', 'facc15', 'f8fafc', 'a855f7'][k]!), x - 0.1 + k * 0.066, H * 0.52 + 0.04, D / 2 + 0.05, 6))
      }
      signY = H * 0.8
      signW = Math.min(W * 0.8, 1.3)
      addEntrance()
      break
    }
    case 'store': {
      const aw = box(W * 0.92, 0.035, 0.4, bodyAccent, 0, 0.08 + H * 0.49, D / 2 + 0.21)
      aw.rotation.x = 0.2
      g.add(aw)
      g.add(box(W + 0.06, 0.05, D + 0.06, bodyAccent, 0, H + 0.025, 0))
      roofY = H + 0.05
      parapet(g, W + 0.06, D + 0.06, roofY, trimM)
      signW = Math.min(W * 0.8, 1.4)
      signY = 0.08 + H * 0.49 + 0.07 + signW / 8
      signZ = D / 2 + 0.05
      addEntrance()
      break
    }
    case 'antenna': {
      g.add(box(W + 0.06, 0.05, D + 0.06, bodyAccent, 0, H + 0.025, 0))
      roofY = H + 0.05
      parapet(g, W + 0.06, D + 0.06, roofY, trimM)
      g.add(cyl(0.04, 0.08, H * 1.1, dark, 6, 0, roofY + H * 0.55, 0))
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.28 - i * 0.07, 0.015, 6, 20), dark)
        ring.rotation.x = Math.PI / 2
        ring.position.y = roofY + 0.35 + i * H * 0.3
        g.add(ring)
      }
      const beacon = glowMat('ff2222', 1)
      g.add(sphere(0.05, beacon, 0, roofY + H * 1.12, 0, 8))
      updates.push((env) => { beacon.emissiveIntensity = Math.sin(env.t * 3.2) > 0.3 ? 3 : 0.1 })
      addEntrance()
      break
    }
    case 'bank': {
      for (let i = 0; i < 3; i++) g.add(box(W * 0.9, 0.05, 0.12, mat('e5e7eb'), 0, 0.105 + i * 0.05, D / 2 + 0.32 - i * 0.1, false))
      for (let i = 0; i < 5; i++) {
        g.add(cyl(0.05, 0.06, H * 0.8, mat('f3f4f6'), 12, -W * 0.38 + i * W * 0.19, 0.24 + H * 0.4, D / 2 + 0.14))
        g.add(box(0.14, 0.04, 0.14, mat('e5e7eb'), -W * 0.38 + i * W * 0.19, 0.24 + H * 0.8 + 0.02, D / 2 + 0.14, false))
      }
      g.add(box(W + 0.1, 0.12, D + 0.32, mat('f3f4f6'), 0, H * 0.9, 0.08))
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, W + 0.1, 3, 1), mat('f3f4f6'))
      ped.rotation.z = Math.PI / 2
      ped.rotation.x = -Math.PI / 2
      ped.scale.set(1, 1, 0.35)
      ped.position.set(0, H + 0.1, D / 2 - 0.2)
      g.add(ped)
      roofY = H
      signY = H * 0.9
      signZ = D / 2 + 0.29
      signW = Math.min(W * 0.8, 1.4)
      addEntrance(0.24)
      break
    }
    case 'phone': {
      // a giant phone standing on a charging dock
      const dockH = 0.36
      g.add(box(1.7, dockH, 1.0, mat(accent, { rough: 0.5 }), 0, dockH / 2, 0))
      g.add(box(1.76, 0.04, 1.06, mat('1f2937'), 0, dockH + 0.02, 0, false))
      const phone = new THREE.Mesh(new RoundedBoxGeometry(1.25, 3.3, 0.42, 4, 0.12), mat('27272a', { rough: 0.3, metal: 0.6 }))
      phone.position.set(0, dockH + 0.04 + 1.65, -0.05)
      phone.castShadow = true
      g.add(phone)
      const boot = screen(192, 512, 1.1, 3.1, (cx, env) => {
        const u = env.t % 14
        cx.fillStyle = '#000'
        cx.fillRect(0, 0, 192, 512)
        if (u < 5) {
          // boot logo: pulsing ring + wordmark
          const k = (Math.sin(env.t * 3) + 1) / 2
          const grd = cx.createRadialGradient(96, 230, 10, 96, 230, 70)
          grd.addColorStop(0, `rgba(168,85,247,${0.4 + k * 0.6})`)
          grd.addColorStop(1, 'rgba(30,64,175,0)')
          cx.fillStyle = grd
          cx.fillRect(0, 140, 192, 180)
          cx.strokeStyle = '#c4b5fd'
          cx.lineWidth = 6
          cx.beginPath()
          cx.arc(96, 230, 40, env.t * 4, env.t * 4 + Math.PI * 1.4)
          cx.stroke()
          cx.fillStyle = '#e9d5ff'
          cx.font = '800 20px system-ui'
          cx.textAlign = 'center'
          cx.fillText('EVOLUTION X', 96, 330)
          cx.font = '12px system-ui'
          cx.fillText('Android 17 · cupid', 96, 352)
        }
        else {
          const grd = cx.createLinearGradient(0, 0, 0, 512)
          grd.addColorStop(0, '#312e81')
          grd.addColorStop(1, '#7c3aed')
          cx.fillStyle = grd
          cx.fillRect(0, 0, 192, 512)
          cx.fillStyle = '#fff'
          cx.textAlign = 'center'
          cx.font = '200 54px system-ui'
          const now = new Date()
          cx.fillText(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`, 96, 110)
          cx.font = '13px system-ui'
          cx.fillText('KernelSU · root ✓', 96, 138)
          const cols = ['#f472b6', '#60a5fa', '#34d399', '#fbbf24', '#f87171', '#a78bfa', '#22d3ee', '#fb923c']
          for (let i = 0; i < 12; i++) {
            const x = 30 + (i % 4) * 44
            const y = 200 + Math.floor(i / 4) * 60
            const pop = Math.min(1, Math.max(0, (u - 5 - i * 0.08) * 3))
            cx.globalAlpha = pop
            cx.fillStyle = cols[i % cols.length]!
            roundRect(cx, x - 16 * pop, y - 16 * pop, 32 * pop, 32 * pop, 9)
            cx.fill()
          }
          cx.globalAlpha = 1
          cx.fillStyle = 'rgba(255,255,255,0.8)'
          roundRect(cx, 60, 486, 72, 5, 3)
          cx.fill()
        }
      }, 0.1, 1.3)
      boot.mesh.position.set(0, phone.position.y, -0.05 + 0.216)
      g.add(boot.mesh)
      updates.push(boot.update)
      // rear camera module with four lenses lighting in turn
      const lensM: THREE.MeshStandardMaterial[] = []
      g.add(box(0.5, 0.5, 0.05, mat('3f3f46', { metal: 0.6, rough: 0.3 }), -0.25, phone.position.y + 1.2, -0.05 - 0.235))
      for (let i = 0; i < 4; i++) {
        const m = glowMat('a78bfa', 0.1)
        lensM.push(m)
        const lens = cyl(0.08, 0.08, 0.04, m, 16, -0.37 + (i % 2) * 0.24, phone.position.y + 1.32 - Math.floor(i / 2) * 0.24, -0.05 - 0.275)
        lens.rotation.x = Math.PI / 2
        g.add(lens)
      }
      updates.push((env) => {
        const k = Math.floor(env.t * 1.5) % 4
        lensM.forEach((m, i) => { m.emissiveIntensity = i === k ? 2.5 : 0.15 })
      })
      // side buttons
      g.add(box(0.03, 0.4, 0.08, mat('52525b', { metal: 0.7 }), 0.64, phone.position.y + 0.7, -0.05))
      roofY = phone.position.y + 1.65
      anchorY = roofY + 0.35
      signW = 1.4
      signY = dockH / 2
      signZ = 0.52
      break
    }
  }

  // ---------- wall logo sign (glows at night) ----------
  const st = signTexture(p)
  const signM = planeMat(st, 0.25)
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(signW, signW / 4), signM)
  sign.position.set(0, signY, signZ)
  g.add(sign)
  updates.push((env) => {
    const f = focusOf()
    signM.emissiveIntensity = (0.25 + env.night * 1.1) * (0.45 + 0.55 * f)
  })

  if (flatRoof && p.style !== 'phone') anchorY = Math.max(anchorY, roofY + 0.5)
  else if (!flatRoof) anchorY = roofY + 0.35

  // ---------- specialty ----------
  switch (p.specialty) {
    case 'hotel': {
      g.add(box(roofW * 0.5, 0.05, roofD * 0.4, mat('e5e7eb'), -roofW * 0.2, roofY + 0.025, roofD * 0.22))
      g.add(box(roofW * 0.44, 0.02, roofD * 0.32, waterMat('38bdf8'), -roofW * 0.2, roofY + 0.06, roofD * 0.22, false))
      for (let k = 0; k < 2; k++) {
        const lounger = box(0.08, 0.02, 0.2, mat('f8fafc'), roofW * 0.12 + k * 0.12, roofY + 0.03, roofD * 0.3, false)
        lounger.rotation.x = -0.15
        g.add(lounger)
      }
      g.add(cyl(0.34, 0.34, 0.03, mat('334155'), 24, roofW * 0.12, roofY + 0.015, -roofD * 0.18))
      const hc = canvas(64, 64)
      hc.g.fillStyle = '#334155'
      hc.g.fillRect(0, 0, 64, 64)
      hc.g.strokeStyle = '#fde047'
      hc.g.lineWidth = 4
      hc.g.beginPath()
      hc.g.arc(32, 32, 28, 0, Math.PI * 2)
      hc.g.stroke()
      hc.g.fillStyle = '#fff'
      hc.g.font = '900 36px system-ui'
      hc.g.textAlign = 'center'
      hc.g.textBaseline = 'middle'
      hc.g.fillText('H', 32, 34)
      const padTop = new THREE.Mesh(new THREE.CircleGeometry(0.33, 24), planeMat(tex(hc.c), 0.1))
      padTop.rotation.x = -Math.PI / 2
      padTop.position.set(roofW * 0.12, roofY + 0.04, -roofD * 0.18)
      g.add(padTop)
      const flags: THREE.Mesh[] = []
      ;['ef4444', 'f59e0b', '2563eb'].forEach((c, i) => {
        const x = -W * 0.3 + i * W * 0.3
        g.add(cyl(0.008, 0.008, 0.5, metal, 5, x, 0.75, D / 2 + 0.55))
        const f = markDyn(box(0.16, 0.1, 0.005, mat(c, { rough: 0.9 }), x + 0.08, 0.95, D / 2 + 0.55, false))
        flags.push(f)
        g.add(f)
      })
      const bell = localPerson(g, rand, { shirt: 'b91c1c', pants: '111827', hair: '1c1917' })
      const cart = new THREE.Group()
      cart.add(box(0.2, 0.02, 0.12, mat('fbbf24', { metal: 0.8, rough: 0.2 }), 0, 0.05, 0))
      cart.add(box(0.08, 0.1, 0.07, mat('7c3aed'), -0.04, 0.11, 0))
      cart.add(box(0.07, 0.08, 0.07, mat('0f766e'), 0.05, 0.1, 0))
      const walker = markDyn(new THREE.Group())
      cart.position.set(0.18, 0, 0)
      walker.add(cart)
      g.add(walker)
      updates.push((env) => {
        const u = (Math.sin(env.t * 0.35) + 1) / 2
        const yaw = Math.cos(env.t * 0.35) >= 0 ? Math.PI / 2 : -Math.PI / 2
        walker.position.set(-0.6 + u * 1.2, 0.08, D / 2 + 0.75)
        walker.rotation.y = yaw
        bell.set(env, walker.position.x, 0.08, walker.position.z, yaw, 0.12)
        flags.forEach((f, i) => { f.rotation.y = Math.sin(env.t * 3 + i) * 0.35 })
      })
      // a helicopter flies in, lands on the helipad, idles and takes off again
      const pad = new THREE.Vector3(roofW * 0.12, roofY + 0.04, -roofD * 0.18)
      const heli = markDyn(new THREE.Group())
      const hPaint = mat('f8fafc', { rough: 0.3, metal: 0.4 })
      const hAccent = mat(color, { rough: 0.35, metal: 0.3 })
      const hDark = mat('1f2937', { rough: 0.5, metal: 0.5 })
      const cabin = new THREE.Mesh(geo('heliBody', () => new THREE.SphereGeometry(0.13, 16, 10)), hPaint)
      cabin.scale.set(1.6, 1, 1)
      cabin.castShadow = true
      heli.add(cabin)
      const canopy = new THREE.Mesh(geo('heliGlass', () => new THREE.SphereGeometry(0.105, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)), mat('0f172a', { rough: 0.08, metal: 0.8 }))
      canopy.rotation.z = -Math.PI / 2
      canopy.position.set(0.1, 0.02, 0)
      heli.add(canopy)
      heli.add(box(0.42, 0.04, 0.04, hAccent, -0.33, 0.04, 0))
      heli.add(box(0.07, 0.11, 0.012, hAccent, -0.53, 0.1, 0))
      heli.add(box(0.1, 0.012, 0.09, hAccent, -0.48, 0.05, 0))
      for (const z of [0.085, -0.085]) {
        heli.add(box(0.38, 0.014, 0.014, hDark, 0, -0.14, z))
        for (const x of [0.09, -0.09]) heli.add(box(0.012, 0.06, 0.012, hDark, x, -0.11, z))
      }
      heli.add(cyl(0.012, 0.012, 0.05, hDark, 6, 0, 0.14, 0))
      const rotor = markDyn(new THREE.Group())
      rotor.position.y = 0.17
      for (let i = 0; i < 3; i++) {
        const blade = box(0.64, 0.005, 0.034, hDark, 0.32, 0, 0, false)
        const arm = new THREE.Group()
        arm.rotation.y = (i / 3) * Math.PI * 2
        arm.add(blade)
        rotor.add(arm)
      }
      heli.add(rotor)
      const tailRotor = markDyn(new THREE.Group())
      tailRotor.position.set(-0.54, 0.09, 0.012)
      tailRotor.add(box(0.012, 0.13, 0.004, hDark, 0, 0, 0, false))
      heli.add(tailRotor)
      const navR = glowMat('ef4444', 2)
      const navG = glowMat('22c55e', 2)
      const strobe = glowMat('ffffff', 0)
      heli.add(sphere(0.012, navR, 0.02, -0.02, -0.13, 6))
      heli.add(sphere(0.012, navG, 0.02, -0.02, 0.13, 6))
      heli.add(sphere(0.014, strobe, -0.55, 0.16, 0, 6))
      heli.scale.setScalar(0.9)
      g.add(heli)
      const landed = pad.clone().add(new THREE.Vector3(0, 0.14 * 0.9 + 0.012, 0))
      const hover = landed.clone().add(new THREE.Vector3(0, 1.3, 0))
      const from = hover.clone().add(new THREE.Vector3(9, 6, -7))
      const to = hover.clone().add(new THREE.Vector3(-10, 7, 8))
      const prev = new THREE.Vector3()
      let rotorSpeed = 30
      const smooth = (u: number) => u * u * (3 - 2 * u)
      updates.push((env) => {
        const T = env.t % 36
        prev.copy(heli.position)
        let spin = 32
        heli.visible = T < 30
        if (T < 7) heli.position.lerpVectors(from, hover, smooth(T / 7))
        else if (T < 10) heli.position.lerpVectors(hover, landed, smooth((T - 7) / 3))
        else if (T < 20) {
          heli.position.copy(landed)
          spin = T < 14 ? THREE.MathUtils.lerp(32, 7, (T - 10) / 4) : 7
        }
        else if (T < 23) {
          spin = 32
          heli.position.lerpVectors(landed, hover, smooth((T - 20) / 3))
        }
        else heli.position.lerpVectors(hover, to, smooth(Math.min(1, (T - 23) / 7)))
        rotorSpeed += (spin - rotorSpeed) * Math.min(1, env.dt * 2)
        rotor.rotation.y += rotorSpeed * env.dt
        tailRotor.rotation.z += rotorSpeed * 1.6 * env.dt
        // face the direction of travel and tilt the nose into it
        const dx = heli.position.x - prev.x
        const dz = heli.position.z - prev.z
        const sp = Math.hypot(dx, dz) / Math.max(env.dt, 1e-3)
        if (sp > 0.05) heli.rotation.y = Math.atan2(-dz, dx)
        heli.rotation.z = THREE.MathUtils.lerp(heli.rotation.z, -Math.min(0.28, sp * 0.06), Math.min(1, env.dt * 3))
        strobe.emissiveIntensity = Math.sin(env.t * 11) > 0.85 ? 4 : 0
        navR.emissiveIntensity = navG.emissiveIntensity = 1 + env.night * 2
      })
      break
    }
    case 'p2p': {
      for (const x of [-0.25, 0.25]) {
        g.add(cyl(0.012, 0.02, 0.6, dark, 6, x, roofY + 0.3, 0))
        g.add(sphere(0.035, glowMat('00dc82', 2), x, roofY + 0.62, 0, 8))
      }
      const mule = markDyn(new THREE.Group())
      const fur = mat('6b4f3a', { rough: 1 })
      mule.add(box(0.26, 0.12, 0.1, fur, 0, 0.2, 0))
      mule.add(box(0.08, 0.12, 0.07, fur, 0.14, 0.28, 0))
      mule.add(box(0.1, 0.06, 0.07, fur, 0.2, 0.3, 0))
      mule.add(box(0.015, 0.08, 0.025, fur, 0.14, 0.38, 0.025))
      mule.add(box(0.015, 0.08, 0.025, fur, 0.14, 0.38, -0.025))
      for (const [x, z] of [[0.1, 0.035], [0.1, -0.035], [-0.1, 0.035], [-0.1, -0.035]] as const) mule.add(box(0.025, 0.14, 0.025, fur, x, 0.07, z))
      mule.position.set(0.55, 0.08, D / 2 + 0.3)
      mule.rotation.y = -0.6
      g.add(mule)
      const packetM = glowMat('00dc82', 2.5)
      const packets: { mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3, u: number, speed: number }[] = []
      const own = new THREE.Vector3()
      updates.push((env) => {
        mule.rotation.z = Math.sin(env.t * 2) * 0.02
        if (!env.peers.length) return
        g.localToWorld(own.set(0, roofY + 0.6, 0))
        if (focusOf() > 0.5 && packets.length < 7 && Math.random() < env.dt * 2.2) {
          const peer = env.peers[Math.floor(Math.random() * env.peers.length)]!
          const out = Math.random() < 0.5
          const from = out ? own.clone() : peer.clone()
          const to = out ? peer.clone() : own.clone()
          if (from.distanceTo(to) > 1) {
            const mesh = new THREE.Mesh(geo('packet', () => new THREE.OctahedronGeometry(0.06)), packetM)
            env.fx.add(mesh)
            packets.push({ mesh, from, to, u: 0, speed: 0.35 + Math.random() * 0.25 })
          }
        }
        for (let i = packets.length - 1; i >= 0; i--) {
          const k = packets[i]!
          k.u += env.dt * k.speed
          if (k.u >= 1) {
            env.fx.remove(k.mesh)
            packets.splice(i, 1)
            continue
          }
          k.mesh.position.lerpVectors(k.from, k.to, k.u)
          k.mesh.position.y += Math.sin(k.u * Math.PI) * (2 + k.from.distanceTo(k.to) * 0.18)
          k.mesh.rotation.y += env.dt * 5
        }
      })
      break
    }
    case 'agents': {
      const radar = markDyn(new THREE.Group())
      radar.position.set(roofW * 0.28, roofY, roofD * 0.2)
      radar.add(cyl(0.03, 0.05, 0.25, dark, 6, 0, 0.12, 0))
      const dish = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2.6), mat('e5e7eb', { metal: 0.6, rough: 0.3 }))
      dish.rotation.x = -1.1
      dish.position.y = 0.3
      radar.add(dish)
      g.add(radar)
      const drones: THREE.Group[] = []
      for (let i = 0; i < 4; i++) {
        const d = markDyn(new THREE.Group())
        d.add(box(0.12, 0.03, 0.12, mat('8b5cf6', { metal: 0.5, rough: 0.3 })))
        for (const [x, z] of [[0.08, 0.08], [0.08, -0.08], [-0.08, 0.08], [-0.08, -0.08]] as const) d.add(box(0.09, 0.004, 0.012, dark, x, 0.025, z, false))
        d.add(sphere(0.02, glowMat(i % 2 ? '22d3ee' : 'f472b6', 2), 0, -0.025, 0, 6))
        drones.push(d)
        g.add(d)
      }
      updates.push((env) => {
        radar.rotation.y += env.dt * 1.2
        drones.forEach((d, i) => {
          const a = env.t * (0.6 + i * 0.12) + i * (Math.PI / 2)
          const r = 1.3 + (i % 2) * 0.35
          d.position.set(Math.cos(a) * r, H * (0.8 + 0.15 * i) + Math.sin(env.t * 2 + i) * 0.1, Math.sin(a) * r)
          d.rotation.y = -a
        })
      })
      anchorY = H * 1.9
      break
    }
    case 'terminal': {
      const scr = screen(256, 256, W * 0.8, H * 0.58, (cx, env) => {
        cx.fillStyle = 'rgba(8,10,20,0.35)'
        cx.fillRect(0, 0, 256, 256)
        cx.drawImage(cx.canvas, 0, -14)
        cx.fillStyle = '#0b1020'
        cx.fillRect(0, 238, 256, 18)
        const lines = ['$ opencode serve', '> mcp: connected ✓', 'const ai = agent()', 'await chat.send()', '> traefik: 200 OK', 'npm run build', '▲ nuxt ready', 'git push origin', '> tinyauth ✓', 'docker compose up']
        const palette = ['#a5b4fc', '#34d399', '#f9a8d4', '#fde68a', '#93c5fd']
        cx.fillStyle = palette[Math.floor(env.t * 3) % palette.length]!
        cx.font = 'bold 15px monospace'
        cx.fillText(lines[Math.floor(env.t * 4) % lines.length]!, 10, 252)
      }, 0.22, 1.6)
      scr.mesh.position.set(0, H * 0.58, D / 2 + 0.185)
      g.add(scr.mesh)
      g.add(box(W * 0.84, H * 0.62, 0.02, dark, 0, H * 0.58, D / 2 + 0.16, false))
      updates.push(scr.update)
      break
    }
    case 'watermark': {
      const bb = screen(256, 160, 1.5, 0.94, (cx, env) => {
        const r = seeded(Math.floor(env.t / 3) + 3)
        const hue = Math.floor(r() * 360)
        const grd = cx.createLinearGradient(0, 0, 256, 160)
        grd.addColorStop(0, `hsl(${hue},80%,60%)`)
        grd.addColorStop(1, `hsl(${(hue + 120) % 360},70%,35%)`)
        cx.fillStyle = grd
        cx.fillRect(0, 0, 256, 160)
        cx.fillStyle = `hsla(${(hue + 60) % 360},90%,75%,0.9)`
        cx.beginPath()
        cx.arc(60 + r() * 140, 50, 22 + r() * 16, 0, Math.PI * 2)
        cx.fill()
        for (let k = 0; k < 3; k++) {
          cx.fillStyle = `hsla(${(hue + 200 + k * 30) % 360},50%,${20 + k * 12}%,0.9)`
          cx.beginPath()
          cx.moveTo(0, 160)
          for (let x = 0; x <= 256; x += 32) cx.lineTo(x, 90 + k * 18 + r() * 30)
          cx.lineTo(256, 160)
          cx.fill()
        }
        const u = (env.t % 3) / 3
        cx.fillStyle = 'rgba(0,0,0,0.85)'
        cx.fillRect(256 * Math.min(1, u * 2.5), 0, 256, 160)
        if (u > 0.45) {
          cx.save()
          cx.translate(128, 80)
          cx.rotate(-0.35)
          cx.globalAlpha = Math.min(1, (u - 0.45) * 4) * 0.7
          cx.fillStyle = '#ffffff'
          cx.font = '900 26px system-ui'
          cx.textAlign = 'center'
          for (let y = -90; y <= 90; y += 45) cx.fillText('© MarkShield', 0, y)
          cx.restore()
        }
        cx.strokeStyle = '#10b981'
        cx.lineWidth = 8
        cx.strokeRect(0, 0, 256, 160)
      }, 0.08, 1.3)
      bb.mesh.position.set(0, roofY + 0.9, D * 0.3 + 0.03)
      g.add(bb.mesh)
      g.add(box(1.56, 1.0, 0.04, dark, 0, roofY + 0.9, D * 0.3))
      g.add(cyl(0.02, 0.02, 0.44, dark, 6, 0.5, roofY + 0.22, D * 0.28))
      g.add(cyl(0.02, 0.02, 0.44, dark, 6, -0.5, roofY + 0.22, D * 0.28))
      updates.push(bb.update)
      anchorY = roofY + 1.6
      break
    }
    case 'vault': {
      const door = markDyn(new THREE.Group())
      door.add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 24), mat('9ca3af', { metal: 0.9, rough: 0.25 })))
      for (let i = 0; i < 6; i++) {
        const spoke = box(0.3, 0.02, 0.02, mat('4b5563', { metal: 0.8 }), 0, 0.03, 0, false)
        spoke.rotation.y = (i / 6) * Math.PI
        door.add(spoke)
      }
      door.rotation.x = Math.PI / 2
      door.position.set(0, 0.24 + H * 0.35, D / 2 + 0.035)
      g.add(door)
      const totp = screen(256, 96, 0.9, 0.34, (cx, env) => {
        cx.fillStyle = '#020617'
        cx.fillRect(0, 0, 256, 96)
        const r = seeded(Math.floor(env.t / 8) * 97 + 11)
        const code = Array.from({ length: 6 }, () => Math.floor(r() * 10)).join('')
        cx.fillStyle = '#fbbf24'
        cx.font = 'bold 54px monospace'
        cx.textAlign = 'center'
        cx.fillText(code.slice(0, 3) + ' ' + code.slice(3), 128, 62)
        const left = 1 - (env.t % 8) / 8
        cx.fillStyle = left < 0.25 ? '#ef4444' : '#22c55e'
        cx.fillRect(10, 80, 236 * left, 8)
      }, 0.1, 1.5)
      totp.mesh.position.set(0, 0.24 + H * 0.66, D / 2 + 0.22)
      g.add(totp.mesh)
      g.add(box(0.94, 0.38, 0.02, dark, 0, 0.24 + H * 0.66, D / 2 + 0.2, false))
      updates.push(totp.update)
      // laser fence along the sides
      const laserM = new THREE.MeshBasicMaterial({ color: 0xff1f1f, transparent: true, opacity: 0.8 })
      for (const y of [0.14, 0.24]) {
        for (const side of [1, -1]) {
          const l = new THREE.Mesh(geo('laserS', () => new THREE.BoxGeometry(0.006, 0.006, 1.8)), laserM)
          l.position.set(side * (W / 2 + 0.12), y, 0)
          g.add(l)
        }
      }
      for (const side of [1, -1]) for (const z of [0.9, -0.9]) g.add(box(0.035, 0.3, 0.035, dark, side * (W / 2 + 0.12), 0.15, z))
      // CRONTO totem + phone scanning it
      const totem = new THREE.Group()
      totem.position.set(W / 2 + 0.36, 0.08, D / 2 + 0.24)
      totem.add(box(0.28, 0.62, 0.08, mat('1e293b'), 0, 0.31, 0))
      const cronto = screen(128, 128, 0.24, 0.24, (cx, env) => {
        cx.fillStyle = '#000'
        cx.fillRect(0, 0, 128, 128)
        const r = seeded(Math.floor(env.t / 4) * 13 + 5)
        const cols = ['#ef4444', '#22c55e', '#3b82f6', '#facc15', '#ffffff', '#000000']
        for (let y = 0; y < 12; y++) {
          for (let x = 0; x < 12; x++) {
            cx.fillStyle = cols[Math.floor(r() * cols.length)]!
            cx.fillRect(4 + x * 10, 4 + y * 10, 9, 9)
          }
        }
      }, 0.25, 1.3)
      cronto.mesh.position.set(0, 0.46, 0.045)
      totem.add(cronto.mesh)
      updates.push(cronto.update)
      const phone = markDyn(new THREE.Group())
      phone.add(box(0.1, 0.18, 0.012, mat('111827', { metal: 0.5 })))
      const ps = screen(64, 112, 0.088, 0.16, (cx, env) => {
        const ok = (env.t % 4) > 2.2
        cx.fillStyle = ok ? '#052e16' : '#0f172a'
        cx.fillRect(0, 0, 64, 112)
        cx.fillStyle = ok ? '#4ade80' : '#93c5fd'
        cx.font = 'bold 14px monospace'
        cx.textAlign = 'center'
        cx.fillText(ok ? '✓ OK' : 'SCAN', 32, 40)
        cx.font = 'bold 18px monospace'
        cx.fillText(ok ? String(1000 + Math.floor((env.t / 4) % 9) * 1111).slice(0, 4) : '····', 32, 72)
      }, 0.2, 1.4)
      ps.mesh.position.z = 0.008
      phone.add(ps.mesh)
      updates.push(ps.update)
      phone.position.set(0, 0.46, 0.28)
      phone.rotation.y = Math.PI
      totem.add(phone)
      const beamM = new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide })
      const beam = markDyn(new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.012), beamM))
      beam.position.set(0, 0.46, 0.05)
      totem.add(beam)
      g.add(totem)
      updates.push((env) => {
        door.rotation.y = Math.sin(env.t * 0.5) * 0.6
        laserM.opacity = 0.45 + Math.sin(env.t * 9) * 0.3
        const u = env.t % 4
        phone.position.y = 0.46 + Math.sin(env.t * 1.3) * 0.02
        phone.rotation.x = Math.sin(env.t * 0.9) * 0.08
        beam.visible = u < 2.2
        beam.position.y = 0.36 + ((u * 0.9) % 1) * 0.2
        beamM.opacity = 0.35 + Math.sin(env.t * 20) * 0.1
      })
      break
    }
    case 'lighthouse': {
      const lh = new THREE.Group()
      lh.position.set(W / 2 + 0.36, 0.06, -D * 0.1)
      const stripes = [mat('f8fafc'), mat('dc2626')]
      lh.add(cyl(0.22, 0.24, 0.1, mat('78716c'), 14, 0, 0.05, 0))
      for (let i = 0; i < 5; i++) lh.add(cyl(0.16 - i * 0.015, 0.17 - i * 0.015, 0.4, stripes[i % 2]!, 14, 0, 0.3 + i * 0.4, 0))
      lh.add(cyl(0.16, 0.16, 0.03, mat('1f2937'), 14, 0, 2.11, 0))
      lh.add(cyl(0.12, 0.12, 0.18, glassM, 14, 0, 2.22, 0))
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.2, 14), mat('dc2626'))
      cap.position.y = 2.41
      lh.add(cap)
      const lamp = glowMat('fde68a', 2)
      lh.add(sphere(0.07, lamp, 0, 2.22, 0, 10))
      const beamM = new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
      const beam = new THREE.Mesh(new THREE.ConeGeometry(0.5, 4, 16, 1, true), beamM)
      beam.geometry.rotateZ(Math.PI / 2)
      beam.geometry.translate(2, 0, 0)
      const pivot = markDyn(new THREE.Group())
      pivot.position.y = 2.22
      pivot.add(beam)
      lh.add(pivot)
      g.add(lh)
      const badge = staticScreen(128, 128, 0.42, 0.42, (cx) => {
        cx.fillStyle = '#052e16'
        cx.beginPath()
        cx.arc(64, 64, 62, 0, Math.PI * 2)
        cx.fill()
        cx.strokeStyle = '#22c55e'
        cx.lineWidth = 10
        cx.beginPath()
        cx.arc(64, 64, 52, 0, Math.PI * 2)
        cx.stroke()
        cx.fillStyle = '#4ade80'
        cx.font = '900 48px system-ui'
        cx.textAlign = 'center'
        cx.textBaseline = 'middle'
        cx.fillText('100', 64, 68)
      }, 1.2)
      badge.position.set(-W * 0.3, H * 0.3 + 0.1, D / 2 + 0.03)
      g.add(badge)
      updates.push((env) => {
        const f = focusOf()
        pivot.rotation.y += env.dt * 1.4
        beamM.opacity = (0.05 + env.night * 0.22) * (0.25 + 0.75 * f)
        lamp.emissiveIntensity = (1.5 + env.night * 2) * (0.5 + 0.5 * f)
      })
      anchorY = 2.9
      break
    }
    case 'bus': {
      showsBusPins = true
      const board = screen(256, 144, W * 0.84, 0.5, (cx, env) => {
        cx.fillStyle = '#030712'
        cx.fillRect(0, 0, 256, 144)
        cx.fillStyle = '#0ea5e9'
        cx.fillRect(0, 0, 256, 26)
        cx.fillStyle = '#fff'
        cx.font = 'bold 17px system-ui'
        cx.fillText('LLEGADAS · ARRIVALS', 10, 19)
        const rows = [['1', 'Plaza Mayor'], ['4', 'Hospital'], ['11', 'Universidad'], ['13', 'Estación']]
        cx.font = 'bold 19px monospace'
        rows.forEach(([line, dest], i) => {
          const m = Math.max(0, Math.floor((i * 3 + 7 - (env.t / 6)) % 12 + 12) % 12)
          cx.fillStyle = '#fbbf24'
          cx.fillText(`L${line}`.padEnd(4, ' '), 10, 50 + i * 26)
          cx.fillStyle = '#e5e7eb'
          cx.fillText(dest!.slice(0, 11), 62, 50 + i * 26)
          cx.fillStyle = m <= 1 ? '#22c55e' : '#fbbf24'
          cx.fillText(m <= 1 ? 'now' : `${m}'`, 206, 50 + i * 26)
        })
      }, 0.5, 1.4)
      board.mesh.position.set(0, H - 0.3, D / 2 + 0.05)
      g.add(board.mesh)
      g.add(box(W * 0.88, 0.54, 0.02, dark, 0, H - 0.3, D / 2 + 0.03, false))
      updates.push(board.update)
      const pin = markDyn(new THREE.Group())
      const pinM = glowMat('ef4444', 0.6)
      pin.add(sphere(0.18, pinM, 0, 0.35, 0, 16))
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.3, 16), pinM)
      tip.rotation.x = Math.PI
      tip.position.y = 0.15
      pin.add(tip)
      pin.add(sphere(0.07, mat('ffffff'), 0, 0.37, 0.12, 10))
      g.add(pin)
      updates.push((env) => {
        pin.position.set(0, roofY + 0.2 + Math.abs(Math.sin(env.t * 2.4)) * 0.25, 0)
        pin.rotation.y += env.dt
      })
      anchorY = roofY + 1.2
      break
    }
    case 'voice': {
      const echo = new THREE.Group()
      echo.add(cyl(0.2, 0.22, 0.42, mat('1e293b', { rough: 0.6 }), 24, 0, 0.21, 0))
      const ringM = glowMat('22d3ee', 2)
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 8, 32), ringM)
      ring.rotation.x = Math.PI / 2
      ring.position.y = 0.43
      echo.add(ring)
      echo.position.set(0, roofY, 0)
      g.add(echo)
      const waves = [0, 1, 2].map(() => {
        const w = markDyn(new THREE.Mesh(geo('wave', () => new THREE.RingGeometry(0.9, 1, 40)), new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false })))
        w.rotation.x = -Math.PI / 2
        w.position.y = roofY + 0.45
        g.add(w)
        return w
      })
      state.speaking = false
      updates.push((env) => {
        const talking = !!state.speaking || Math.sin(env.t * 0.5) > 0.6
        ringM.emissiveIntensity = talking ? 1.5 + Math.sin(env.t * 10) * 1.2 : 0.3
        waves.forEach((w, i) => {
          const u = ((env.t * (talking ? 0.9 : 0.4) + i / 3) % 1)
          w.scale.setScalar(0.25 + u * 1.3)
          ;(w.material as THREE.MeshBasicMaterial).opacity = talking ? (1 - u) * 0.7 : 0
        })
      })
      anchorY = roofY + 1
      break
    }
    case 'finance': {
      g.add(cyl(0.12, 0.16, 1.1, mat('78716c'), 12, W * 0.3, roofY + 0.55, -D * 0.25))
      g.add(cyl(0.135, 0.135, 0.06, mat('dc2626'), 12, W * 0.3, roofY + 0.95, -D * 0.25))
      const ticker = screen(512, 48, W * 0.96, 0.14, (cx, env) => {
        cx.fillStyle = '#022c22'
        cx.fillRect(0, 0, 512, 48)
        cx.fillStyle = '#a3e635'
        cx.font = 'bold 30px monospace'
        const txt = 'DEGIRO ▸ MODELO 720 ✓  AEAT ▲ 5 MIN  IBEX 35 ▲ 0.8%  EUR/USD 1.09  '
        const off = (env.t * 80) % (txt.length * 18)
        cx.fillText(txt + txt, -off, 36)
      }, 0.05, 1.5)
      ticker.mesh.position.set(0, H - 0.14, D / 2 + 0.03)
      g.add(ticker.mesh)
      updates.push(ticker.update)
      const coinM = mat('facc15', { metal: 0.9, rough: 0.2, emissive: 'a16207', ei: 0.3 })
      const coins: { m: THREE.Mesh, v: THREE.Vector3, life: number }[] = []
      const top = new THREE.Vector3(W * 0.3, roofY + 1.12, -D * 0.25)
      updates.push((env) => {
        if (focusOf() > 0.5 && coins.length < 10 && Math.random() < env.dt * 3) {
          const m = new THREE.Mesh(geo('coin', () => new THREE.CylinderGeometry(0.06, 0.06, 0.015, 14)), coinM)
          m.position.copy(top)
          g.add(m)
          coins.push({ m, v: new THREE.Vector3((Math.random() - 0.5) * 0.8, 1.4 + Math.random() * 0.6, (Math.random() - 0.5) * 0.8), life: 0 })
          if (env.selectedId === p.id && Math.random() < 0.3) env.sfx.coin()
        }
        for (let i = coins.length - 1; i >= 0; i--) {
          const c = coins[i]!
          c.life += env.dt
          c.v.y -= env.dt * 2.8
          c.m.position.addScaledVector(c.v, env.dt)
          c.m.rotation.x += env.dt * 8
          if (c.m.position.y < roofY || c.life > 3) {
            g.remove(c.m)
            coins.splice(i, 1)
          }
        }
      })
      anchorY = roofY + 1.6
      break
    }
    case 'lights': {
      // Aigostar lights driven by Home Assistant scenes
      const scenes = [
        { en: 'Relax', c: '#ff9f43' },
        { en: 'Movie', c: '#7c3aed' },
        { en: 'Party', c: 'party' },
        { en: 'Focus', c: '#dbeafe' },
        { en: 'Night', c: '#1d4ed8' },
      ]
      // smart lights are on day and night: windows ignore the dusk switch-on
      for (const m of lit) (m.userData.forceLit as { value: number }).value = 1
      const strip = glowMat('ffffff', 1.5)
      const strips = [strip]
      for (const sx of [1, -1]) {
        for (const sz of [1, -1]) g.add(box(0.025, H - 0.3, 0.025, strip, sx * (W / 2 + 0.05), H / 2 + 0.1, sz * (D / 2 + 0.05), false))
      }
      g.add(box(W + 0.12, 0.025, 0.025, strip, 0, H + 0.02, D / 2 + 0.07, false))
      // string lights across the front garden (3 shared colours)
      const bulbs = [glowMat('ffffff', 2), glowMat('ffffff', 2), glowMat('ffffff', 2)]
      for (let i = 0; i < 9; i++) {
        const x = -0.8 + i * 0.2
        const sag = Math.sin((i / 8) * Math.PI) * 0.1
        g.add(sphere(0.022, bulbs[i % 3]!, x, 0.62 - sag, D / 2 + 0.62, 8))
      }
      g.add(cyl(0.01, 0.01, 0.62, dark, 5, -0.82, 0.31, D / 2 + 0.62))
      g.add(cyl(0.01, 0.01, 0.62, dark, 5, 0.82, 0.31, D / 2 + 0.62))
      const panel = screen(192, 96, 0.34, 0.17, (cx, env) => {
        const s = scenes[Math.floor(env.t / 4) % scenes.length]!
        cx.fillStyle = '#0f172a'
        cx.fillRect(0, 0, 192, 96)
        drawGlyph(cx, G.lightBulb ?? [], 10, 18, 56, s.c === 'party' ? `hsl(${(env.t * 120) % 360},90%,60%)` : s.c)
        cx.fillStyle = '#e2e8f0'
        cx.font = 'bold 22px system-ui'
        cx.fillText(s.en, 76, 44)
        cx.font = '15px system-ui'
        cx.fillStyle = '#94a3b8'
        cx.fillText(`${60 + Math.floor((env.t * 7) % 40)}% · HA`, 76, 70)
      }, 0.2, 1.3)
      panel.mesh.position.set(0.45, 0.36, D / 2 + 0.035)
      g.add(panel.mesh)
      updates.push(panel.update)
      const cc = new THREE.Color()
      updates.push((env) => {
        const s = scenes[Math.floor(env.t / 4) % scenes.length]!
        const party = s.c === 'party'
        strips.forEach((m, i) => {
          if (party) cc.setHSL(((env.t * 0.4 + i * 0.18) % 1), 0.9, 0.55)
          else cc.set(s.c)
          m.color.copy(cc)
          m.emissive.copy(cc)
        })
        bulbs.forEach((m, i) => {
          cc.setHSL(party ? ((env.t * 0.6 + i * 0.11) % 1) : ((i * 0.13) % 1), 0.85, 0.6)
          if (!party) cc.lerp(new THREE.Color(s.c), 0.6)
          m.color.copy(cc)
          m.emissive.copy(cc)
          m.emissiveIntensity = 1.2 + env.night * 2
        })
        // windows take the scene colour, day and night
        for (const m of lit) {
          if (party) m.emissive.setHSL(((env.t * 0.3) % 1), 0.85, 0.6)
          else m.emissive.set(s.c)
        }
      })
      break
    }
    case 'halock': {
      // Home Assistant dashboard → signal → smart lock → door opens
      const hub = new THREE.Group()
      hub.position.set(-W * 0.3, roofY - 0.02, D * 0.05)
      hub.add(box(0.18, 0.1, 0.1, mat('f8fafc'), 0, 0.3, 0))
      const haM = planeMat(labelTexture('', '18bcf2', G.homeassistant), 0.6)
      const ha = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.08), haM)
      ha.position.set(-0.05, 0.3, 0.052)
      hub.add(ha)
      hub.add(cyl(0.008, 0.008, 0.3, dark, 4, 0.06, 0.5, 0))
      hub.add(cyl(0.03, 0.03, 0.26, mat('cbd5e1'), 8, 0, 0.13, 0))
      g.add(hub)
      const lockLed = glowMat('22c55e', 2)
      g.add(box(0.05, 0.1, 0.03, dark, 0.2, 0.3, D / 2 + 0.035, false))
      g.add(box(0.025, 0.025, 0.01, lockLed, 0.2, 0.33, D / 2 + 0.054, false))
      const fp = glowMat('38bdf8', 1)
      g.add(box(0.03, 0.03, 0.01, fp, 0.2, 0.27, D / 2 + 0.054, false))
      const dash = screen(192, 128, 0.36, 0.24, (cx, env) => {
        const u = env.t % 12
        const st = u < 2 ? 'locked' : u < 3.2 ? 'unlocking' : u < 7.5 ? 'unlocked' : u < 8.5 ? 'locking' : 'locked'
        cx.fillStyle = '#111827'
        cx.fillRect(0, 0, 192, 128)
        cx.fillStyle = '#18bcf2'
        cx.fillRect(0, 0, 192, 22)
        cx.fillStyle = '#fff'
        cx.font = 'bold 13px system-ui'
        cx.fillText('Home Assistant', 8, 15)
        drawGlyph(cx, (st === 'unlocked' ? G.lockOpen : G.lockClosed) ?? [], 12, 34, 46, st === 'unlocked' ? '#60a5fa' : st === 'locked' ? '#4ade80' : '#fbbf24')
        cx.fillStyle = '#e5e7eb'
        cx.font = 'bold 16px system-ui'
        cx.fillText('Front door', 68, 52)
        cx.font = '14px system-ui'
        cx.fillStyle = st === 'unlocked' ? '#93c5fd' : st === 'locked' ? '#86efac' : '#fde68a'
        cx.fillText({ locked: 'Locked', unlocking: 'Unlocking…', unlocked: 'Unlocked', locking: 'Locking…' }[st], 68, 74)
        cx.fillStyle = '#9ca3af'
        cx.font = '11px system-ui'
        cx.fillText('🔋 87% · Bluetooth', 10, 104)
        cx.fillText(u > 8.5 ? 'auto-lock' : 'by Home Assistant', 104, 104)
      }, 0.2, 1.3)
      dash.mesh.position.set(0.52, 0.34, D / 2 + 0.035)
      g.add(dash.mesh)
      updates.push(dash.update)
      const sig = markDyn(sphere(0.04, glowMat('18bcf2', 3), 0, 0, 0, 8))
      g.add(sig)
      const resident = localPerson(g, rand, { shirt: '16a34a' })
      const from = new THREE.Vector3(-W * 0.3, roofY + 0.5, D * 0.05)
      const to = new THREE.Vector3(0.2, 0.32, D / 2 + 0.06)
      updates.push((env) => {
        const u = env.t % 12
        const unlocked = u > 3.2 && u < 8.5
        lockLed.color.set(unlocked ? '#3b82f6' : '#22c55e')
        lockLed.emissive.set(unlocked ? '#3b82f6' : u > 2 && u < 3.2 ? '#f59e0b' : '#22c55e')
        fp.emissiveIntensity = u > 1.4 && u < 2 ? 3 : 0.8
        sig.visible = u > 2 && u < 3.2
        if (sig.visible) {
          const k = (u - 2) / 1.2
          sig.position.lerpVectors(from, to, k)
          sig.position.y += Math.sin(k * Math.PI) * 0.5
        }
        const open = u > 3.4 && u < 7.2 ? Math.min(1, (u - 3.4) * 2, (7.2 - u) * 2) : 0
        if (refs.door) refs.door.rotation.y = -open * 1.4
        // resident walks up, waits, goes in
        const z0 = D / 2 + 1.1
        if (u < 3.4) resident.set(env, 0, 0.08, THREE.MathUtils.lerp(z0, D / 2 + 0.35, Math.min(1, u / 2)), Math.PI, u < 2 ? 0.3 : 0)
        else if (u < 5.5) {
          const z = THREE.MathUtils.lerp(D / 2 + 0.35, D / 2 - 0.1, Math.min(1, (u - 3.6) / 1.2))
          resident.set(env, 0, 0.08, z, Math.PI, 0.3, 0, z > D / 2 - 0.05)
        }
        else resident.set(env, 0, 0, 0, 0, 0, 0, false)
        if (u > 3.2 && u < 3.3 && env.selectedId === p.id) env.sfx.click()
      })
      if (refs.door) markDyn(refs.door)
      break
    }
    case 'rom':
      break
    case 'homelab': {
      // garage server room with the laptop server and a blinking rack
      const gx = W / 2 + 0.3
      g.add(box(0.56, 0.5, D * 0.8, mat(wallColor), gx, 0.33, 0.1))
      g.add(box(0.62, 0.05, D * 0.84, mat('57534e'), gx, 0.6, 0.1))
      g.add(box(0.5, 0.42, 0.02, mat('0b1020'), gx, 0.29, D * 0.5 + 0.12, false))
      g.add(box(0.2, 0.36, 0.14, dark, gx - 0.12, 0.27, D * 0.5 + 0.02))
      const leds: THREE.MeshStandardMaterial[] = []
      for (let i = 0; i < 6; i++) {
        const m = glowMat(i % 3 === 0 ? '22c55e' : i % 3 === 1 ? '38bdf8' : 'f59e0b', 1)
        leds.push(m)
        g.add(box(0.12, 0.012, 0.01, m, gx - 0.12, 0.14 + i * 0.05, D * 0.5 + 0.095, false))
      }
      // the old laptop running Proxmox
      g.add(box(0.2, 0.012, 0.14, mat('6b7280', { metal: 0.6 }), gx + 0.12, 0.3, D * 0.5 + 0.02))
      const lap = screen(128, 80, 0.19, 0.12, (cx, env) => {
        cx.fillStyle = '#0b1320'
        cx.fillRect(0, 0, 128, 80)
        cx.fillStyle = '#e57000'
        cx.fillRect(0, 0, 128, 14)
        cx.fillStyle = '#fff'
        cx.font = 'bold 10px monospace'
        cx.fillText('Proxmox VE', 4, 10)
        for (let i = 0; i < 5; i++) {
          const v = (Math.sin(env.t * 1.5 + i) + 1) / 2
          cx.fillStyle = '#1e293b'
          cx.fillRect(6, 20 + i * 11, 116, 7)
          cx.fillStyle = v > 0.8 ? '#f59e0b' : '#22c55e'
          cx.fillRect(6, 20 + i * 11, 116 * (0.2 + v * 0.7), 7)
        }
      }, 0.25, 1.4)
      lap.mesh.position.set(gx + 0.12, 0.37, D * 0.5 - 0.035)
      lap.mesh.rotation.x = -0.25
      g.add(lap.mesh)
      updates.push(lap.update)
      // roof: the Docker whale carrying the containers that run the house
      const whale = new THREE.Group()
      whale.position.set(-0.12, roofY + 0.18, -0.05)
      const blue = mat('2496ed', { rough: 0.5 })
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 12), blue)
      body.scale.set(1.9, 0.62, 1)
      body.castShadow = true
      whale.add(body)
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.3, 3), blue)
      tail.rotation.z = Math.PI / 2
      tail.position.set(-0.62, 0.1, 0)
      whale.add(tail)
      whale.add(sphere(0.03, mat('ffffff'), 0.42, 0.05, 0.25, 8))
      whale.add(sphere(0.03, mat('ffffff'), 0.42, 0.05, -0.25, 8))
      g.add(whale)
      const services: [string, string, string][] = [
        ['Home Assistant', '18bcf2', 'homeassistant'], ['n8n', 'ea4b71', 'n8n'], ['Jellyfin', '7b2bd0', 'jellyfin'],
        ['ESPHome', '374151', 'esphome'], ['Frigate', '0f766e', 'cog'], ['WAHA', '16a34a', 'whatsapp'],
      ]
      services.forEach(([name, col, icon], i) => {
        const t = labelTexture(name, col, G[icon])
        const x = -0.3 + (i % 3) * 0.31
        const y = roofY + 0.4 + Math.floor(i / 3) * 0.125
        g.add(box(0.3, 0.12, 0.13, mat(col, { rough: 0.6 }), x, y, -0.05))
        const lm = planeMat(t, 0.3)
        for (const side of [1, -1]) {
          const lbl = new THREE.Mesh(geo('ctLabel', () => new THREE.PlaneGeometry(0.28, 0.1)), lm)
          lbl.position.set(x, y, -0.05 + side * 0.071)
          if (side < 0) lbl.rotation.y = Math.PI
          g.add(lbl)
        }
      })
      // watchtower: one container glows cyan while its image updates
      const glow = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0, depthWrite: false })
      const halo = markDyn(new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.15, 0.16), glow))
      halo.position.set(-0.3 + 0.31, roofY + 0.4 + 0.125, -0.05)
      g.add(halo)
      // crane lifting a new container ("docker compose up")
      const crane = markDyn(new THREE.Group())
      crane.position.set(-W / 2 - 0.2, 0.08, -D * 0.35)
      crane.add(box(0.05, 2.3, 0.05, mat('facc15'), 0, 1.15, 0))
      const jib = markDyn(new THREE.Group())
      jib.position.y = 2.3
      jib.add(box(1.4, 0.04, 0.05, mat('facc15'), 0.5, 0, 0))
      jib.add(box(0.2, 0.12, 0.1, dark, -0.25, -0.05, 0))
      const hook = markDyn(new THREE.Group())
      hook.add(markDyn(cyl(0.004, 0.004, 1, dark, 4, 0, 0.5, 0)))
      const load = new THREE.Mesh(geo('container', () => new THREE.BoxGeometry(0.3, 0.12, 0.13)), mat('2496ed'))
      hook.add(load)
      jib.add(hook)
      crane.add(jib)
      g.add(crane)
      updates.push((env) => {
        leds.forEach((m, i) => { m.emissiveIntensity = Math.sin(env.t * (3 + i) + i) > 0 ? 2.5 : 0.2 })
        whale.position.y = roofY + 0.18 + Math.sin(env.t * 1.2) * 0.02
        const u = env.t % 10
        jib.rotation.y = Math.sin(env.t * 0.3) * 0.5 - 0.3
        const x = 0.9
        const drop = u < 5 ? 1.6 - u * 0.25 : 0.35 + (u - 5) * 0.25
        hook.position.set(x, -drop, 0)
        ;(hook.children[0] as THREE.Mesh).scale.y = drop
        ;(hook.children[0] as THREE.Mesh).position.y = drop / 2
        load.position.y = 0
        glow.opacity = u > 6 && u < 7.5 ? 0.35 + Math.sin(env.t * 12) * 0.2 : 0
      })
      signY = H * 0.75
      signZ = D / 2 + 0.06
      anchorY = roofY + 1.0
      break
    }
  }

  // ---------- security kit: CCTV sweeping + guard at the door ----------
  if (p.secure) {
    const cam = markDyn(new THREE.Group())
    cam.add(box(0.1, 0.05, 0.05, mat('f8fafc'), 0.04, 0, 0))
    cam.add(sphere(0.012, glowMat('ef4444', 2), 0.09, 0, 0.02, 6))
    cam.position.set(W / 2 - 0.05, Math.min(massH - 0.1, 1.2), D / 2 + 0.06)
    g.add(cam)
    const guard = localPerson(g, rand, { shirt: '1e3a8a', pants: '0f172a', hair: '0f172a' })
    updates.push((env) => {
      cam.rotation.y = Math.sin(env.t * 0.8) * 0.9 + 0.5
      const alarmed = env.alarmId === p.id
      guard.set(env, -W / 2 + 0.05, 0.08, D / 2 + 0.32, alarmed ? Math.sin(env.t * 6) : Math.sin(env.t * 0.3) * 0.6, alarmed ? 0.3 : 0, 1)
    })
  }

  // ---------- contact shadow + aviation light on tall roofs ----------
  if (p.style !== 'phone') g.add(aoDecal((W + 0.45) * 1.45, (D + 0.45) * 1.45, true, 0.064))
  else g.add(aoDecal(2.4, 1.5, true, 0.064))
  if (roofY > 3.2 && p.style !== 'antenna') {
    const av = glowMat('ff2a2a', 0)
    g.add(sphere(0.03, av, roofW * 0.38, roofY + 0.1, -roofD * 0.38, 8))
    g.add(cyl(0.008, 0.008, 0.1, dark, 4, roofW * 0.38, roofY + 0.05, -roofD * 0.38))
    updates.push((env) => { av.emissiveIntensity = (Math.sin(env.t * 2.4 + seed) > 0.9 ? 4 : 0.12) * (0.35 + env.night) })
  }

  // ---------- alarm beacon + selection ring ----------
  // alarm beacon: grey dome at rest, flashing red during a break-in
  const alarmM = new THREE.MeshStandardMaterial({ color: 0x94a3b8, emissive: 0xef4444, emissiveIntensity: 0, roughness: 0.4 })
  const beaconDome = new THREE.Mesh(geo('beaconDome', () => new THREE.SphereGeometry(0.06, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2)), alarmM)
  beaconDome.position.set(-roofW * 0.35, roofY + 0.02, roofD * 0.35)
  g.add(beaconDome)
  const ringM = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#' + color), transparent: true, opacity: 0, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12,
  })
  const ring = markDyn(new THREE.Mesh(new THREE.RingGeometry(1.35, 1.48, 48), ringM))
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.1
  ring.renderOrder = 3
  g.add(ring)

  const hasFocus = () => state.focus !== undefined
  // animated screens / billboards: quieter on supporting buildings
  const screens: THREE.MeshStandardMaterial[] = []
  g.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined
    if (m && !Array.isArray(m) && m.userData.screen !== undefined && !screens.includes(m)) screens.push(m)
  })
  updates.push((env) => {
    const f = focusOf()
    const glow = (env.glow ?? 1) * (0.45 + 0.55 * f)
    // supporting buildings sit a touch darker than the hero (street view only)
    const shade = 0.8 + 0.2 * f
    for (const m of lit) {
      m.emissiveIntensity = (p.specialty === 'lights' ? 0.7 + env.night * 0.8 : 0.85 + env.night * 0.55) * glow
      if (hasFocus()) m.color.setScalar(shade)
    }
    if (hasFocus()) for (const m of screens) m.emissiveIntensity = (m.userData.screen as number) * (0.4 + 0.6 * f)
    const alarmed = env.alarmId === p.id
    const flash = alarmed && Math.sin(env.t * 14) > 0
    alarmM.emissiveIntensity = alarmed ? (flash ? 4 : 0.3) : 0
    alarmM.color.set(alarmed ? '#ef4444' : '#94a3b8')
    const active = env.selectedId === p.id ? 1 : env.hoveredId === p.id ? 0.7 : 0
    ringM.color.set(alarmed ? '#ef4444' : '#' + color)
    const target = alarmed ? 0.9 : active * (0.55 + Math.sin(env.t * 4) * 0.2)
    ringM.opacity += (target - ringM.opacity) * Math.min(1, env.dt * 8)
    ring.scale.setScalar(1 + Math.sin(env.t * 2) * 0.03)
  })

  trimShadows(g, 0.16)
  g.add(bakeStatic(g))
  g.userData.projectId = p.id
  g.traverse((o) => { o.userData.projectId = p.id })

  return {
    group: g,
    project: p,
    anchor: new THREE.Vector3(0, anchorY, 0),
    entrance: new THREE.Vector3(0, 0, D / 2 + 0.5),
    update: env => updates.forEach(u => u(env)),
    showsBusPins,
    state,
  }
}

/** seated rider helper re-exported for the police unit */
export { poseSeated }

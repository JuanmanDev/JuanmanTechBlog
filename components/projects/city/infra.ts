/**
 * Sky life for both city views: drifting clouds (their shadows sweep over the
 * city), the clickable "cloud district" of hosting providers, animated data
 * links from buildings to where they run, and a flock of birds.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { CityProject } from './cityData'
import { canvas, drawGlyph, roundRect, seeded, tex, type CityEnv } from './kit'

/** fluffy cloud: merged icosahedron puffs with a flattened base */
function cloudGeometry(rand: () => number, size: number) {
  const puffs: THREE.BufferGeometry[] = []
  const n = 5 + Math.floor(rand() * 4)
  for (let i = 0; i < n; i++) {
    const r = size * (0.45 + rand() * 0.45)
    const g = new THREE.IcosahedronGeometry(r, 2)
    const x = (i / (n - 1) - 0.5) * size * 2.6
    g.translate(x, Math.sin((i / (n - 1)) * Math.PI) * size * 0.35 + rand() * size * 0.15, (rand() - 0.5) * size * 0.8)
    puffs.push(g)
  }
  const merged = mergeGeometries(puffs, false)!
  puffs.forEach(p => p.dispose())
  const pos = merged.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) < -size * 0.15) pos.setY(i, -size * 0.15 - (pos.getY(i) + size * 0.15) * 0.15)
  merged.computeVertexNormals()
  return merged
}

const cloudMat = () => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xffffff, emissiveIntensity: 0.08, flatShading: false })

/** decorative drifting clouds inside a box area */
export class CloudLayer {
  readonly group = new THREE.Group()
  private items: { m: THREE.Mesh, speed: number }[] = []
  private mat = cloudMat()
  private day = new THREE.Color(0xffffff)
  private dusk = new THREE.Color(0x6b7394)

  constructor(count: number, private area: { x0: number, x1: number, z0: number, z1: number, y0: number, y1: number }, seed = 3) {
    const rand = seeded(seed)
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(cloudGeometry(rand, 0.8 + rand() * 0.9), this.mat)
      m.position.set(
        area.x0 + rand() * (area.x1 - area.x0),
        area.y0 + rand() * (area.y1 - area.y0),
        area.z0 + rand() * (area.z1 - area.z0),
      )
      m.castShadow = true
      m.receiveShadow = false
      m.rotation.y = rand() * 0.6 - 0.3
      this.group.add(m)
      this.items.push({ m, speed: 0.25 + rand() * 0.35 })
    }
  }

  update(env: CityEnv) {
    const { x0, x1 } = this.area
    for (const c of this.items) {
      c.m.position.x += c.speed * env.dt
      if (c.m.position.x > x1) c.m.position.x = x0
    }
    this.mat.color.copy(this.day).lerp(this.dusk, env.night * 0.85)
    this.mat.emissiveIntensity = 0.08 * (1 - env.night)
  }
}

/** pill-shaped label texture with a brand glyph */
function providerLabel(p: CityProject, sub: string) {
  const { c, g } = canvas(512, 150)
  roundRect(g, 6, 6, 500, 138, 69)
  g.fillStyle = 'rgba(255,255,255,0.96)'
  g.fill()
  g.lineWidth = 6
  g.strokeStyle = '#' + p.color
  g.stroke()
  g.beginPath()
  g.arc(75, 75, 52, 0, Math.PI * 2)
  g.fillStyle = '#' + p.color
  g.fill()
  drawGlyph(g, p.glyph, 43, 43, 64, '#ffffff')
  g.fillStyle = '#0f172a'
  g.font = '800 46px system-ui, sans-serif'
  g.textBaseline = 'alphabetic'
  g.fillText(p.title, 145, 72)
  g.fillStyle = '#475569'
  g.font = '500 26px system-ui, sans-serif'
  let s = sub
  while (g.measureText(s).width > 340 && s.length > 4) s = s.slice(0, -2)
  g.fillText(s === sub ? s : s + '…', 145, 110)
  return tex(c)
}

export interface ProviderCloud {
  project: CityProject
  group: THREE.Group
  /** world point where data links arrive */
  port: THREE.Vector3
  /**
   * resting position the cloud bobs around (taken from `group.position` on the
   * first update unless set before; write to it to move the cloud)
   */
  home: THREE.Vector3
  update: (env: CityEnv) => void
}

/** big clickable cloud carrying a provider's logo */
export function makeProviderCloud(p: CityProject, subtitle: string, seed: number): ProviderCloud {
  const rand = seeded(seed)
  const group = new THREE.Group()
  const mat = cloudMat()
  const body = new THREE.Mesh(cloudGeometry(rand, 1.5), mat)
  body.castShadow = true
  group.add(body)
  // tinted underside glow in the brand colour
  const under = new THREE.Mesh(
    new THREE.CircleGeometry(2.2, 32),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#' + p.color), transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide }),
  )
  under.rotation.x = Math.PI / 2
  under.position.y = -0.3
  group.add(under)
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: providerLabel(p, subtitle), depthWrite: false, transparent: true }))
  label.scale.set(3.4, 1.0, 1)
  label.position.y = 1.9
  group.add(label)
  group.traverse((o) => { o.userData.projectId = p.id })
  const home = new THREE.Vector3(Number.NaN, 0, 0)
  const port = new THREE.Vector3()
  const dusk = new THREE.Color(0x7b83a6)
  const white = new THREE.Color(0xffffff)
  const update = (env: CityEnv) => {
    if (Number.isNaN(home.x)) home.copy(group.position)
    group.position.set(home.x, home.y + Math.sin(env.t * 0.5 + seed) * 0.25, home.z)
    const sel = env.selectedId === p.id || env.hoveredId === p.id
    const s = sel ? 1.08 + Math.sin(env.t * 4) * 0.03 : 1
    label.scale.set(3.4 * s, 1.0 * s, 1)
    ;(under.material as THREE.MeshBasicMaterial).opacity = sel ? 0.55 : 0.22 + env.night * 0.2
    mat.color.copy(white).lerp(dusk, env.night * 0.7)
    port.copy(group.position).setY(group.position.y - 0.4)
  }
  return { project: p, group, port, home, update }
}

/** particles flowing from buildings up to their cloud (one draw call) */
export class LinkBeams {
  readonly mesh: THREE.InstancedMesh
  private links: { from: THREE.Vector3, to: THREE.Vector3, color: THREE.Color, n: number }[] = []
  private m = new THREE.Matrix4()
  private p = new THREE.Vector3()
  private q = new THREE.Quaternion()
  private s = new THREE.Vector3()
  private ctrl = new THREE.Vector3()
  private fade = 0

  constructor(private max = 400) {
    this.mesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.07, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }),
      max,
    )
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    this.mesh.renderOrder = 5
  }

  /** replace the active links (from/to are live vectors, read every frame) */
  set(links: { from: THREE.Vector3, to: THREE.Vector3, color: string }[]) {
    this.links = links.map(l => ({ from: l.from, to: l.to, color: new THREE.Color('#' + l.color), n: 14 }))
    this.fade = 0
  }

  update(env: CityEnv) {
    this.fade = Math.min(1, this.fade + env.dt * 2)
    let k = 0
    for (const l of this.links) {
      const dist = l.from.distanceTo(l.to)
      this.ctrl.lerpVectors(l.from, l.to, 0.5)
      this.ctrl.y = Math.max(l.from.y, l.to.y) + 1.5 + dist * 0.12
      for (let i = 0; i < l.n && k < this.max; i++, k++) {
        const u = (env.t * 0.35 + i / l.n) % 1
        const a = (1 - u) * (1 - u)
        const b = 2 * (1 - u) * u
        const c = u * u
        this.p.set(
          a * l.from.x + b * this.ctrl.x + c * l.to.x,
          a * l.from.y + b * this.ctrl.y + c * l.to.y,
          a * l.from.z + b * this.ctrl.z + c * l.to.z,
        )
        const sc = (0.5 + Math.sin(u * Math.PI) * 0.8) * this.fade
        this.m.compose(this.p, this.q, this.s.setScalar(sc))
        this.mesh.setMatrixAt(k, this.m)
        this.mesh.setColorAt(k, l.color)
      }
    }
    this.mesh.count = k
    this.mesh.instanceMatrix.needsUpdate = true
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
  }
}

/** a flock of birds circling above the city (daytime) */
export class Birds {
  readonly group = new THREE.Group()
  private birds: { g: THREE.Group, l: THREE.Mesh, r: THREE.Mesh, phase: number, radius: number, h: number, speed: number }[] = []

  constructor(count: number, private center: THREE.Vector3, spread = 8) {
    const rand = seeded(11)
    const m = new THREE.MeshStandardMaterial({ color: 0x1f2937, side: THREE.DoubleSide, roughness: 1 })
    const wing = new THREE.BufferGeometry()
    wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.28, 0, 0.06, 0.06, 0, -0.1], 3))
    wing.computeVertexNormals()
    for (let i = 0; i < count; i++) {
      const g = new THREE.Group()
      const l = new THREE.Mesh(wing, m)
      const r = new THREE.Mesh(wing, m)
      r.scale.x = -1
      g.add(l, r)
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.18), m))
      this.group.add(g)
      this.birds.push({ g, l, r, phase: rand() * Math.PI * 2, radius: spread * (0.4 + rand() * 0.6), h: 7 + rand() * 3, speed: 0.18 + rand() * 0.1 })
    }
  }

  update(env: CityEnv) {
    this.group.visible = env.night < 0.6
    for (const b of this.birds) {
      const a = env.t * b.speed + b.phase
      b.g.position.set(this.center.x + Math.cos(a) * b.radius, b.h + Math.sin(env.t * 0.7 + b.phase) * 0.4, this.center.z + Math.sin(a) * b.radius)
      b.g.rotation.y = -a
      const flap = Math.sin(env.t * 9 + b.phase) * 0.7
      b.l.rotation.z = flap
      b.r.rotation.z = -flap
    }
  }
}

/** water jets for fountains: droplets on parabolic arcs (one draw call total) */
export class FountainJets {
  readonly mesh: THREE.InstancedMesh
  private jets: { x: number, y: number, z: number, h: number, spread: number }[] = []
  private m = new THREE.Matrix4()
  private q = new THREE.Quaternion()
  private p = new THREE.Vector3()
  private s = new THREE.Vector3()

  constructor(private max = 360) {
    this.mesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.016, 6, 4),
      new THREE.MeshStandardMaterial({ color: 0xcfeeff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.8, emissive: 0x6fb8ff, emissiveIntensity: 0.15 }),
      max,
    )
    this.mesh.frustumCulled = false
    this.mesh.count = 0
  }

  add(x: number, y: number, z: number, h = 0.5, spread = 0.3) {
    this.jets.push({ x, y, z, h, spread })
  }

  update(env: CityEnv) {
    if (!this.jets.length) return
    const per = Math.floor(this.max / this.jets.length)
    let k = 0
    for (const j of this.jets) {
      for (let i = 0; i < per; i++, k++) {
        const u = (env.t * 0.85 + i / per) % 1
        const a = i * 2.39996 // golden angle → even spread
        const r = j.spread * u * (0.75 + ((i * 7) % 5) / 20)
        this.p.set(j.x + Math.cos(a) * r, j.y + j.h * 4 * u * (1 - u), j.z + Math.sin(a) * r)
        this.m.compose(this.p, this.q, this.s.setScalar(1 - u * 0.45))
        this.mesh.setMatrixAt(k, this.m)
      }
    }
    this.mesh.count = k
    this.mesh.instanceMatrix.needsUpdate = true
  }
}


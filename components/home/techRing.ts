/**
 * The outer ring of the home scene: big brand badges (Vue, Nuxt, TypeScript…)
 * orbiting the active formation. Only the badges related to what is on screen
 * are shown; when the section changes, the others shrink away and the rest
 * glide to evenly spaced slots around the ring.
 */
import * as THREE from 'three'
import type { TechIcon } from './techIcons'

/** ring radius and badge size, both relative to the formation radius; `squash` flattens the orbit vertically */
export interface RingLayout { radius: number, size: number, squash?: number }

const TEX = 192
const HEPTA = 7
const TWO_PI = Math.PI * 2

function heptaPath(g: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  g.beginPath()
  for (let k = 0; k < HEPTA; k++) {
    const a = -Math.PI / 2 + (k / HEPTA) * TWO_PI
    const x = cx + Math.cos(a) * r
    const y = cy + Math.sin(a) * r
    if (k) g.lineTo(x, y)
    else g.moveTo(x, y)
  }
  g.closePath()
}

function luminance(hex: string) {
  const n = Number.parseInt(hex, 16)
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255
}

/** a sharp heptagonal badge with the brand mark in its own colour */
function drawBadge(c: HTMLCanvasElement, icon: TechIcon, dark: boolean) {
  const g = c.getContext('2d')!
  const cx = TEX / 2
  const cy = TEX / 2
  const r = TEX * 0.45
  g.clearRect(0, 0, TEX, TEX)
  g.save()
  g.shadowColor = dark ? 'rgba(0,0,0,0.55)' : 'rgba(15,23,42,0.2)'
  g.shadowBlur = TEX * 0.06
  g.shadowOffsetY = TEX * 0.025
  heptaPath(g, cx, cy, r)
  g.fillStyle = dark ? '#111827' : '#ffffff'
  g.fill()
  g.restore()
  heptaPath(g, cx, cy, r)
  g.lineWidth = TEX * 0.016
  g.strokeStyle = dark ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.1)'
  g.stroke()
  // near-black brands (Vercel, GitHub, MCP…) turn white on the dark badge
  g.fillStyle = dark && luminance(icon.color) < 0.2 ? '#f8fafc' : '#' + icon.color
  const s = (TEX * 0.52) / 24
  g.save()
  g.translate(cx - 12 * s, cy - 12 * s + TEX * 0.01)
  g.scale(s, s)
  for (const d of icon.paths) g.fill(new Path2D(d))
  g.restore()
}

/** overshoot a little on the way in, so badges pop rather than fade */
function easeOutBack(t: number) {
  const c = 1.6
  const u = t - 1
  return 1 + (c + 1) * u * u * u + c * u * u
}

export function createTechRing(scene: THREE.Scene, icons: Record<string, TechIcon>, opts: { reduced: boolean, dark: boolean }) {
  const items = Object.entries(icons).map(([id, icon]) => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = TEX
    drawBadge(canvas, icon, opts.dark)
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false, opacity: 0 })
    const sprite = new THREE.Sprite(mat)
    sprite.visible = false
    sprite.renderOrder = 5
    scene.add(sprite)
    return { id, icon, canvas, tex, mat, sprite, vis: 0, target: 0, slot: 0, slotTarget: 0 }
  })
  const byId = new Map(items.map(it => [it.id, it]))

  let layout: RingLayout = { radius: 1.6, size: 0.26 }
  let phase = 0
  let ready = false
  const center = new THREE.Vector2()
  let radius = 0

  /** show exactly these badges (unknown ids are ignored) */
  function setActive(ids: string[], next?: RingLayout) {
    if (next) layout = next
    const act = ids.filter(id => byId.has(id))
    const m = act.length
    if (!m) {
      for (const it of items) it.target = 0
      return
    }
    // rotate the new slot set so a badge that stays on screen doesn't jump
    let offset = 0
    const keep = act.find(id => byId.get(id)!.vis > 0.5)
    if (keep) offset = byId.get(keep)!.slotTarget - (act.indexOf(keep) * TWO_PI) / m
    for (const it of items) {
      const k = act.indexOf(it.id)
      it.target = k >= 0 ? 1 : 0
      if (k < 0) continue
      const s = offset + (k * TWO_PI) / m
      if (it.vis < 0.05) {
        it.slot = s
        it.slotTarget = s
        continue
      }
      // the short way round
      const d = ((((s - it.slotTarget) % TWO_PI) + TWO_PI * 1.5) % TWO_PI) - Math.PI
      it.slotTarget += d
    }
  }

  /**
   * Per frame: follow the formation centre (cx, cy) and radius R (world units),
   * never wider than maxR so the ring stays on screen on small viewports.
   */
  function update(dt: number, cx: number, cy: number, R: number, maxR: number) {
    if (!opts.reduced) phase += dt * 0.11
    const k = Math.min(1, dt * 3)
    if (!ready) {
      center.set(cx, cy)
      radius = R
      ready = true
    }
    center.x += (cx - center.x) * k
    center.y += (cy - center.y) * k
    radius += (R - radius) * k
    const ringR = Math.min(radius * layout.radius, maxR)
    const badge = (ringR / layout.radius) * layout.size
    for (const it of items) {
      it.vis += (it.target - it.vis) * Math.min(1, dt * (it.target ? 3.2 : 4.5))
      if (it.vis < 0.01 && !it.target) {
        it.sprite.visible = false
        continue
      }
      it.slot += (it.slotTarget - it.slot) * Math.min(1, dt * 2.4)
      const a = phase + it.slot + Math.PI / 2
      // a slightly tilted orbit: badges at the bottom swing forward, the top ones back
      const front = -Math.sin(a)
      const x = center.x + Math.cos(a) * ringR
      const y = center.y + Math.sin(a) * ringR * (layout.squash ?? 0.9)
      const z = front * ringR * 0.2
      const bob = opts.reduced ? 0 : Math.sin(phase * 9 + it.slot * 3) * badge * 0.06
      it.sprite.position.set(x, y + bob, z)
      const s = badge * easeOutBack(Math.min(1, it.vis)) * (1 + front * 0.08)
      it.sprite.scale.set(s, s, 1)
      it.mat.opacity = Math.min(1, it.vis) * (0.9 + front * 0.1)
      it.sprite.visible = true
    }
  }

  function setDark(dark: boolean) {
    for (const it of items) {
      drawBadge(it.canvas, it.icon, dark)
      it.tex.needsUpdate = true
    }
  }

  function dispose() {
    for (const it of items) {
      scene.remove(it.sprite)
      it.tex.dispose()
      it.mat.dispose()
    }
  }

  return { setActive, update, setDark, dispose }
}

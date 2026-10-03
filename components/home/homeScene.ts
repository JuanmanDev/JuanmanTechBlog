/**
 * Home page 3D scene (plain three.js).
 *
 * - A frosted, iridescent glass heptagon (the site's logo shape) with a
 *   gradient neon rim — always in the background, framing everything.
 * - N particles drawn by two InstancedMeshes: glossy balls and heptagonal
 *   tiles. Each particle springs toward its slot in the active Formation;
 *   switching formation staggers the hand-over and adds a swirl, so the cloud
 *   visibly breaks apart and regroups into the next shape.
 * - Transparent canvas: the page colours show through (light & dark themes).
 */
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { DAWN, HEPTA_SPIN, PARTICLE_BASE, densityScale, type Formation } from './formations'
import { createTechRing, type RingLayout } from './techRing'
import type { TechIcon } from './techIcons'

/** anchor in CSS px (viewport coordinates) + size in px (formation diameter) */
export interface SceneAnchor { x: number, y: number, size: number, progress?: number }

export interface HomeSceneApi {
  setFormation: (f: Formation, anchor: () => SceneAnchor) => void
  burst: () => void
  setDark: (dark: boolean) => void
  pointer: (x: number, y: number, active: boolean) => void
  /** brand badges to show on the outer ring (ids of `techIcons`), with the ring's size */
  setTech: (ids: string[], layout?: RingLayout) => void
  dispose: () => void
}

const HEPTA = 7

/** sharp heptagon outline (a vertex on top) as a 2D point loop */
function heptagon(radius: number, rot = Math.PI / 2) {
  const pts: THREE.Vector2[] = []
  for (let k = 0; k < HEPTA; k++) {
    const a = rot + (k / HEPTA) * Math.PI * 2
    pts.push(new THREE.Vector2(Math.cos(a) * radius, Math.sin(a) * radius))
  }
  return pts
}

/** flat heptagonal band (outer − inner), mitred corners, a hair of depth */
function heptaBand(outer: number, inner: number, rot = Math.PI / 2, depth = 0.012) {
  const shape = new THREE.Shape(heptagon(outer, rot))
  shape.holes.push(new THREE.Path(heptagon(inner, rot).reverse()))
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 1 })
}

function gradientAt(t: number) {
  const u = (((t % 1) + 1) % 1) * (DAWN.length - 1)
  const i = Math.floor(u)
  const a = DAWN[i]!
  const b = DAWN[i + 1] ?? a
  const f = u - i
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f] as const
}

export function createHomeScene(canvas: HTMLCanvasElement, opts: { count: number, reducedMotion: boolean, dark: boolean, mobile: boolean, tech?: Record<string, TechIcon> }): HomeSceneApi {
  const N = opts.count
  /** particles shrink as their number grows (see densityScale) */
  const dens = densityScale(N)
  const reduced = opts.reducedMotion
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, opts.mobile ? 1.4 : 1.75))
  renderer.setClearColor(0x000000, 0)
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.outputColorSpace = THREE.SRGBColorSpace

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100)
  camera.position.set(0, 0, 12)
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04)
  scene.environment = envRT.texture

  const hemi = new THREE.HemisphereLight(0xffffff, 0x3b3552, 0.55)
  const key = new THREE.DirectionalLight(0xffffff, 1.7)
  key.position.set(4, 6, 8)
  const rim = new THREE.DirectionalLight(0xc4b5fd, 0.9)
  rim.position.set(-6, -3, -5)
  scene.add(hemi, key, rim)

  // ---------------------------------------------------------------------
  // glass heptagon (unit radius; scaled per formation)
  // ---------------------------------------------------------------------
  const hepta = new THREE.Group()
  // sharp corners everywhere: a single chamfer on the glass, mitred bands for the rims
  const faceGeo = new THREE.ExtrudeGeometry(new THREE.Shape(heptagon(1)), { depth: 0.06, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.03, bevelSegments: 1, curveSegments: 1 })
  faceGeo.center()
  const faceMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, transparent: true, opacity: 0.3, roughness: 0.08, metalness: 0,
    clearcoat: 1, clearcoatRoughness: 0.05, iridescence: 1, iridescenceIOR: 1.33, iridescenceThicknessRange: [180, 760],
    envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false, flatShading: true,
  })
  const face = new THREE.Mesh(faceGeo, faceMat)
  face.renderOrder = 2
  hepta.add(face)
  const rimGeo = heptaBand(1.07, 1.035)
  {
    const pos = rimGeo.attributes.position as THREE.BufferAttribute
    const colors = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) {
      const a = Math.atan2(pos.getY(i), pos.getX(i))
      const c = gradientAt(a / (Math.PI * 2) + 0.5)
      colors.set(c, i * 3)
    }
    rimGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  }
  const rimMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, opacity: 1 })
  const rimMesh = new THREE.Mesh(rimGeo, rimMat)
  rimMesh.position.z = 0.06
  rimMesh.renderOrder = 3
  hepta.add(rimMesh)
  // inner heptagon: shares the glass's position and tilt but spins the other way, on its own clock
  const innerMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, toneMapped: false, depthWrite: false })
  const inner = new THREE.Mesh(heptaBand(0.73, 0.716, Math.PI / 2 + Math.PI / HEPTA, 0.006), innerMat)
  inner.position.z = 0.07
  inner.renderOrder = 3
  hepta.add(inner)
  // soft glow behind the heptagon
  const glowCanvas = document.createElement('canvas')
  glowCanvas.width = glowCanvas.height = 256
  {
    const g = glowCanvas.getContext('2d')!
    const grd = g.createRadialGradient(128, 128, 10, 128, 128, 128)
    grd.addColorStop(0, 'rgba(139,92,246,0.55)')
    grd.addColorStop(0.45, 'rgba(236,72,153,0.18)')
    grd.addColorStop(1, 'rgba(79,70,229,0)')
    g.fillStyle = grd
    g.fillRect(0, 0, 256, 256)
  }
  const glowTex = new THREE.CanvasTexture(glowCanvas)
  glowTex.colorSpace = THREE.SRGBColorSpace
  const glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, opacity: 0.6 })
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), glowMat)
  glow.position.z = -0.4
  glow.renderOrder = 1
  hepta.add(glow)
  scene.add(hepta)

  // outer ring of tech badges
  const ring = createTechRing(scene, opts.tech ?? {}, { reduced, dark: opts.dark })

  // ---------------------------------------------------------------------
  // particles: balls + heptagonal tiles
  // ---------------------------------------------------------------------
  const ballMat = new THREE.MeshPhysicalMaterial({ roughness: 0.26, metalness: 0.04, clearcoat: 0.85, clearcoatRoughness: 0.12, envMapIntensity: 1.1 })
  const balls = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, opts.mobile ? 1 : 2), ballMat, N)
  const tileGeo = new THREE.CylinderGeometry(1, 1, 0.42, HEPTA, 1).rotateX(Math.PI / 2)
  const tileMat = new THREE.MeshPhysicalMaterial({ roughness: 0.3, metalness: 0.22, clearcoat: 0.6, flatShading: true, envMapIntensity: 1.2 })
  const tiles = new THREE.InstancedMesh(tileGeo, tileMat, N)
  for (const m of [balls, tiles]) {
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    m.frustumCulled = false
    scene.add(m)
  }

  // particle state
  const P = new Float32Array(N * 3)
  const V = new Float32Array(N * 3)
  const C = new Float32Array(N * 3).fill(0.6)
  const S = new Float32Array(N)
  const POLY = new Float32Array(N)
  const STR = new Float32Array(N).fill(1)
  const ANG = new Float32Array(N)
  const K = new Float32Array(N)
  const SEED = new Float32Array(N)
  const SWITCH = new Float32Array(N) // time when the particle adopts the new formation
  const rand = Math.random
  for (let i = 0; i < N; i++) {
    // intro: start scattered on a big shell, the cloud assembles on load
    const a = rand() * Math.PI * 2
    const b = Math.acos(rand() * 2 - 1)
    const r = 9 + rand() * 6
    P[i * 3] = Math.sin(b) * Math.cos(a) * r
    P[i * 3 + 1] = Math.sin(b) * Math.sin(a) * r
    P[i * 3 + 2] = Math.cos(b) * r - 4
    K[i] = reduced ? 60 : 9 + rand() * 9
    SEED[i] = rand() * 100
    ANG[i] = rand() * Math.PI * 2
  }

  // formations: current + previous (for the staggered hand-over)
  let cur: { f: Formation, anchor: () => SceneAnchor } | null = null
  let prev: { f: Formation, anchor: () => SceneAnchor } | null = null
  let chaos = reduced ? 0 : 1.4
  let clock = 0
  let switchedAt = 0
  let spinBoost = 0

  function setFormation(f: Formation, anchor: () => SceneAnchor) {
    if (cur && cur.f.key === f.key) {
      cur.anchor = anchor
      return
    }
    prev = cur
    cur = { f, anchor }
    switchedAt = clock
    for (let i = 0; i < N; i++) SWITCH[i] = clock + (reduced ? 0 : Math.random() * 0.45)
    if (!reduced && prev) {
      chaos = Math.max(chaos, 0.9)
      for (let i = 0; i < N * 3; i++) V[i] = V[i]! + (Math.random() - 0.5) * 2.2
    }
  }

  // viewport ↔ world
  let W = 1
  let H = 1
  let pxToWorld = 0.01
  function resize() {
    W = canvas.clientWidth || window.innerWidth
    H = canvas.clientHeight || window.innerHeight
    renderer.setSize(W, H, false)
    camera.aspect = W / H
    camera.updateProjectionMatrix()
    const worldH = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    pxToWorld = worldH / H
  }
  resize()
  const ro = new ResizeObserver(resize)
  ro.observe(canvas)

  const pointerState = { x: 0, y: 0, wx: 0, wy: 0, active: false, px: 0, py: 0 }
  function pointer(x: number, y: number, active: boolean) {
    pointerState.active = active
    pointerState.x = x
    pointerState.y = y
    pointerState.wx = (x - W / 2) * pxToWorld
    pointerState.wy = -(y - H / 2) * pxToWorld
  }

  function burst() {
    if (reduced) return
    spinBoost = 1
    chaos = Math.max(chaos, 1.1)
    for (let i = 0; i < N; i++) {
      const x = P[i * 3]!
      const y = P[i * 3 + 1]!
      const l = Math.hypot(x, y) || 1
      V[i * 3] = V[i * 3]! + (x / l) * 3.5
      V[i * 3 + 1] = V[i * 3 + 1]! + (y / l) * 3.5
      V[i * 3 + 2] = V[i * 3 + 2]! + (Math.random() - 0.3) * 3
    }
  }

  /** per-theme glass look; opacities are scaled by the formation's backdrop opacity */
  const look = { face: 0.32, inner: 0.5, glow: 0.35 }
  function setDark(dark: boolean) {
    scene.environmentIntensity = dark ? 0.75 : 1
    look.face = dark ? 0.1 : 0.32
    look.inner = dark ? 0.3 : 0.5
    look.glow = dark ? 0.6 : 0.35
    // dark: a thin violet-tinted pane (a bright env reflection reads as grey there)
    faceMat.color.set(dark ? 0x8b7cf6 : 0xffffff)
    faceMat.envMapIntensity = dark ? 0.7 : 1.6
    innerMat.color.set(dark ? 0xffffff : 0x6366f1)
    glowMat.blending = dark ? THREE.AdditiveBlending : THREE.NormalBlending
    glowMat.needsUpdate = true
    hemi.intensity = dark ? 0.45 : 0.6
    ring.setDark(dark)
  }
  setDark(opts.dark)

  // ---------------------------------------------------------------------
  // per-frame
  // ---------------------------------------------------------------------
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const qTile = new THREE.Quaternion()
  const qBar = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2)
  const qBarF = new THREE.Quaternion()
  const qYaw = new THREE.Quaternion()
  const qSpin = new THREE.Quaternion()
  const zAxis = new THREE.Vector3(0, 0, 1)
  const yAxis = new THREE.Vector3(0, 1, 0)
  const xAxis = new THREE.Vector3(1, 0, 0)
  const pos = new THREE.Vector3()
  const scl = new THREE.Vector3()
  const loc = new THREE.Vector3()
  const hideScale = new THREE.Vector3(0.0001, 0.0001, 0.0001)
  const heptaState = { x: 0, y: 0, z: 0, s: 1.6, o: 0 }
  const frameCache = { cur: { cx: 0, cy: 0, R: 1, yaw: 0, pitch: 0, rotZ: 0 }, prev: { cx: 0, cy: 0, R: 1, yaw: 0, pitch: 0, rotZ: 0 } }

  function frameFor(entry: { f: Formation, anchor: () => SceneAnchor }, out: typeof frameCache.cur) {
    const a = entry.anchor()
    out.cx = (a.x - W / 2) * pxToWorld
    out.cy = -(a.y - H / 2) * pxToWorld
    out.R = (a.size / 2) * pxToWorld
    const prog = reduced ? 0 : (a.progress ?? 0)
    out.yaw = entry.f.orbitAxis === 'z' ? pointerState.wx * 0.02 : prog * 0.55 + Math.sin(clock * 0.35) * 0.18
    out.pitch = (entry.f.orbitAxis === 'z' ? -pointerState.wy * 0.02 : -prog * 0.12) + (entry.f.tilt ?? 0)
    out.rotZ = entry.f.orbitAxis === 'z' ? clock * entry.f.spin : 0
  }

  /** target world position of particle i in a given formation frame */
  function target(entry: { f: Formation }, fr: typeof frameCache.cur, i: number, out: THREE.Vector3) {
    const f = entry.f
    loc.set(f.pos[i * 3]!, f.pos[i * 3 + 1]!, f.pos[i * 3 + 2]!)
    let stretch = f.stretch[i]!
    if (f.animate && !reduced) stretch = f.animate(clock, i, loc) ?? stretch
    const orb = reduced ? 0 : f.orbit[i]!
    if (orb) {
      if (f.orbitAxis === 'z') loc.applyAxisAngle(zAxis, clock * orb)
      else loc.applyAxisAngle(yAxis, clock * orb)
    }
    if (fr.rotZ) loc.applyAxisAngle(zAxis, fr.rotZ)
    loc.applyAxisAngle(yAxis, fr.yaw)
    loc.applyAxisAngle(xAxis, fr.pitch)
    out.set(fr.cx + loc.x * fr.R, fr.cy + loc.y * fr.R, loc.z * fr.R)
    return stretch
  }

  let raf = 0
  let disposed = false
  let last = performance.now()
  const tgt = new THREE.Vector3()

  function frame() {
    if (disposed) return
    raf = requestAnimationFrame(frame)
    const now = performance.now()
    // real-time even on slow GPUs; semi-implicit Euler stays stable up to ~0.2 s here
    const dt = Math.min(1 / 12, (now - last) / 1000)
    last = now
    if (document.hidden || !cur) return
    clock += dt
    chaos = Math.max(0, chaos - dt * 0.9)
    spinBoost *= Math.exp(-dt * 3)

    frameFor(cur, frameCache.cur)
    if (prev) frameFor(prev, frameCache.prev)
    const fr = frameCache.cur
    const baseR = fr.R * PARTICLE_BASE * dens
    const f = cur.f
    const fPrev = prev?.f

    // pointer repulsion radius in world units
    const pr = Math.min(W, H) * 0.11 * pxToWorld
    // columns stand on the formation's floor, so they follow its yaw / tilt
    qBarF.setFromAxisAngle(xAxis, fr.pitch).multiply(qYaw.setFromAxisAngle(yAxis, fr.yaw)).multiply(qBar)

    for (let i = 0; i < N; i++) {
      const useNew = !prev || clock >= SWITCH[i]!
      const entry = useNew ? cur : prev!
      const src = useNew ? f : fPrev!
      const stretch = target(entry, useNew ? fr : frameCache.prev, i, tgt)
      const k = K[i]!
      const damp = 2 * Math.sqrt(k) * 0.72
      const ix = i * 3
      let ax = (tgt.x - P[ix]!) * k - V[ix]! * damp
      let ay = (tgt.y - P[ix + 1]!) * k - V[ix + 1]! * damp
      let az = (tgt.z - P[ix + 2]!) * k - V[ix + 2]! * damp
      if (chaos > 0.01) {
        const sd = SEED[i]!
        const sw = chaos * fr.R * 2.2
        ax += Math.sin(P[ix + 1]! * 1.3 + clock * 1.7 + sd) * sw
        ay += Math.sin(P[ix + 2]! * 1.7 + clock * 1.3 + sd * 2) * sw
        az += Math.sin(P[ix]! * 1.1 + clock * 1.5 + sd * 3) * sw
      }
      if (pointerState.active && !reduced) {
        const dx = P[ix]! - pointerState.wx
        const dy = P[ix + 1]! - pointerState.wy
        const d = Math.hypot(dx, dy)
        if (d < pr && d > 1e-4) {
          const push = (1 - d / pr) * 60 * fr.R
          ax += (dx / d) * push
          ay += (dy / d) * push
        }
      }
      const vx = V[ix]! + ax * dt
      const vy = V[ix + 1]! + ay * dt
      const vz = V[ix + 2]! + az * dt
      V[ix] = vx
      V[ix + 1] = vy
      V[ix + 2] = vz
      P[ix] = P[ix]! + vx * dt
      P[ix + 1] = P[ix + 1]! + vy * dt
      P[ix + 2] = P[ix + 2]! + vz * dt

      // appearance eases toward the slot's colour / size / shape
      const kc = Math.min(1, dt * 3.2)
      C[ix] = C[ix]! + (src.col[ix]! - C[ix]!) * kc
      C[ix + 1] = C[ix + 1]! + (src.col[ix + 1]! - C[ix + 1]!) * kc
      C[ix + 2] = C[ix + 2]! + (src.col[ix + 2]! - C[ix + 2]!) * kc
      S[i] = S[i]! + (src.scale[i]! - S[i]!) * Math.min(1, dt * 4)
      POLY[i] = POLY[i]! + (src.poly[i]! - POLY[i]!) * Math.min(1, dt * 2.6)
      STR[i] = STR[i]! + (stretch - STR[i]!) * Math.min(1, dt * 5)
      ANG[i] = ANG[i]! + dt * (0.4 + (SEED[i]! % 1) * 0.8)

      const flight = Math.min(1, Math.hypot(V[ix]!, V[ix + 1]!, V[ix + 2]!) / (fr.R * 6))
      const size = S[i]! * baseR * (1 - flight * 0.35)
      pos.set(P[ix]!, P[ix + 1]!, P[ix + 2]!)
      const ballS = size * (1 - POLY[i]!)
      const tileS = size * POLY[i]! * 1.15
      if (ballS > 1e-4) balls.setMatrixAt(i, m4.compose(pos, q.identity(), scl.setScalar(ballS)))
      else balls.setMatrixAt(i, m4.compose(pos, q.identity(), hideScale))
      if (tileS > 1e-4) {
        if (STR[i]! > 1.05) {
          qTile.copy(qBarF)
          scl.set(tileS, tileS, tileS * STR[i]!)
        }
        else {
          qSpin.setFromAxisAngle(zAxis, ANG[i]!)
          qTile.setFromAxisAngle(yAxis, Math.sin(ANG[i]! * 0.6) * 0.5).multiply(qSpin)
          scl.set(tileS, tileS, tileS * Math.max(0.2, STR[i]!))
        }
        tiles.setMatrixAt(i, m4.compose(pos, qTile, scl))
      }
      else tiles.setMatrixAt(i, m4.compose(pos, q.identity(), hideScale))
      const c = tmpColor.setRGB(C[ix]!, C[ix + 1]!, C[ix + 2]!)
      balls.setColorAt(i, c)
      tiles.setColorAt(i, c)
    }
    if (prev && clock - switchedAt > 0.6) prev = null
    balls.instanceMatrix.needsUpdate = true
    tiles.instanceMatrix.needsUpdate = true
    if (balls.instanceColor) balls.instanceColor.needsUpdate = true
    if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true

    // heptagon follows the formation's backdrop placement
    const hp = f.hepta
    const kh = Math.min(1, dt * 2.4)
    heptaState.x += (fr.cx + hp.x * fr.R - heptaState.x) * kh
    heptaState.y += (fr.cy + hp.y * fr.R - heptaState.y) * kh
    heptaState.z += (hp.z * fr.R * 0.6 - heptaState.z) * kh
    heptaState.s += (hp.scale * fr.R - heptaState.s) * kh
    heptaState.o += (hp.opacity - heptaState.o) * Math.min(1, dt * 2)
    hepta.position.set(heptaState.x, heptaState.y, heptaState.z)
    hepta.scale.setScalar(Math.max(0.001, heptaState.s * (1 - spinBoost * 0.35)))
    // the glass turns one way (in step with the hero ring); the inner heptagon the other way
    hepta.rotation.z = reduced ? 0 : clock * HEPTA_SPIN + spinBoost * Math.PI * 4
    const innerAngle = reduced ? 0 : -clock * HEPTA_SPIN * 2.4 - spinBoost * Math.PI * 2
    inner.rotation.z = innerAngle - hepta.rotation.z
    hepta.rotation.x = reduced ? 0 : -pointerState.wy * 0.015 + Math.sin(clock * 0.4) * 0.06
    hepta.rotation.y = reduced ? 0 : pointerState.wx * 0.02 + Math.cos(clock * 0.3) * 0.08
    rimMat.opacity = heptaState.o
    innerMat.opacity = look.inner * heptaState.o
    faceMat.opacity = look.face * heptaState.o
    glowMat.opacity = look.glow * heptaState.o

    // the badge ring keeps a margin inside the viewport
    ring.update(dt, fr.cx, fr.cy, fr.R, Math.min(W, H) * 0.5 * pxToWorld * 0.86)

    renderer.render(scene, camera)
  }
  const tmpColor = new THREE.Color()
  frame()

  function dispose() {
    disposed = true
    cancelAnimationFrame(raf)
    ro.disconnect()
    scene.traverse((o) => {
      const mm = o as THREE.Mesh
      mm.geometry?.dispose()
      const mats = Array.isArray(mm.material) ? mm.material : mm.material ? [mm.material] : []
      mats.forEach(m => m.dispose())
    })
    ring.dispose()
    glowTex.dispose()
    envRT.dispose()
    pmrem.dispose()
    renderer.dispose()
  }

  return {
    setFormation,
    setTech: ring.setActive,
    burst,
    setDark,
    pointer,
    dispose,
  }
}

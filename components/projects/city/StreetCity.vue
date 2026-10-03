<script setup lang="ts">
/**
 * One-street city laid out like a carousel.
 * Every project lines the north pavement facing the avenue (my homelab closes
 * the street); the south side is a neighbourhood of low houses, gardens, a
 * plaza and a playground, with a hazy skyline behind; the cloud providers
 * drift in when a project is selected.
 * The camera glides from building to building (arrows, keys, wheel, drag or
 * swipe). Cars and buses obey pedestrian lights, buses stop at the Bus
 * Salamanca station and the Alexa stop, pedestrians use the crosswalks.
 *
 * Readability rules (one project at a time):
 * - "calm" stage grade, a soft key light on the focused building, neighbours
 *   a touch darker, a hazy low skyline behind and a CSS vignette
 * - one label (the focused building); provider clouds + data links only
 *   appear for the selected project; effects that leave a building (packets,
 *   coins) and robbers only happen at the focused building
 */
import * as THREE from 'three'
import { cityBuildings, clouds as cloudDefs, hostedOn } from './cityData'
import {
  Crowd, animateVehicle, bakeStatic, box, clearKitCaches, cyl, decalMat, makeBench, makeBikeRack, makeBin, makeBusStop,
  makeBush, makeFillerBuilding, makeFlowerBed, makeHydrant, makeLamp, makeSignalMats, makeStreetTree, makeTrafficLight,
  makeTree, makeVehicle, mat, seeded, setSignal, slab, sphere, updateFillers, updateLamps, groundMat, waterMat, updateWater,
  updateVehicleShared,
  type CityEnv, type LightState, type VehicleType,
} from './kit'
import { buildProjectBuilding, clearBuildingCaches, updateBuildingsShared, type ProjectBuilding } from './buildings'
import { Birds, CloudLayer, FountainJets, LinkBeams, makeProviderCloud, type ProviderCloud } from './infra'
import { createStage, type TodMode } from './stage'
import { Security, type PolicePlanner, type SecureSite, type SecurityEvent } from './security'
import { CitySfx } from './sfx'
import type { CityPin } from './types'
import CityPins from './CityPins.vue'

const props = defineProps<{
  index: number
  selectedId: string | null
  tod: TodMode
  sound: boolean
  loc: 'en' | 'es'
}>()

const emit = defineEmits<{
  (e: 'update:index', i: number): void
  (e: 'select', id: string | null): void
  (e: 'security', ev: SecurityEvent): void
  (e: 'ready'): void
}>()

const hostRef = ref<HTMLElement | null>(null)
const pinsRef = ref<{ place: (id: string, x: number, y: number, v: boolean) => void } | null>(null)
const speaking = ref(false)

const SPACING = 5.2
const N = cityBuildings.length
const X_MIN = -16
const X_MAX = (N - 1) * SPACING + 16
const LEN = X_MAX - X_MIN
const MID = (X_MIN + X_MAX) / 2
const SW = 1.25
const LOT_Z = -3.0
const xOf = (i: number) => i * SPACING
const CROSSINGS = [1, 5, 9, 13].filter(i => i < N - 1).map(i => xOf(i) + SPACING / 2)
const idxOf = (id: string) => cityBuildings.findIndex(p => p.id === id)
const STOPS = [
  { id: 'bus-salamanca-alexa', x: xOf(idxOf('bus-salamanca-alexa')) + 0.75 },
  { id: 'bus-salamanca-web', x: xOf(idxOf('bus-salamanca-web')) + 0.75 },
].sort((a, b) => b.x - a.x) // buses run −x: the easternmost stop comes first
const BUS_DOOR = 0.49
const STOP_Z = -1.5 - 0.2

// car lights: green 10 s, yellow 2 s, red 8 s (pedestrians walk)
function carLight(t: number, offset: number): LightState {
  const u = (((t + offset) % 20) + 20) % 20
  return u < 10 ? 'green' : u < 12 ? 'yellow' : 'red'
}
const walkPhase = (t: number, offset: number) => {
  const u = (((t + offset) % 20) + 20) % 20
  return u >= 12.5 && u < 17.5
}

const BUS_LINES = ['L1', 'L4']
const focusedId = computed(() => cityBuildings[props.index]?.id ?? null)
const isFocus = (id: string) => props.selectedId === id || focusedId.value === id
const busPinsOn = computed(() => isFocus('bus-salamanca-web') || isFocus('bus-salamanca-alexa'))
const alexa = cityBuildings.find(p => p.id === 'bus-salamanca-alexa')!
const pins = computed<CityPin[]>(() => [
  ...cityBuildings.map(p => ({ id: p.id, title: p.title, subtitle: p.subtitle[props.loc] ?? p.subtitle.en, color: p.color, glyph: p.glyph })),
  ...BUS_LINES.map((l, i) => ({ id: `bus-${i}`, title: `${l} · ${1 + i * 4}'`, color: '0ea5e9', glyph: [], kind: 'bus' as const })),
  {
    id: 'speech-alexa', kind: 'speech' as const, color: alexa.color, glyph: alexa.glyph,
    title: props.loc === 'es' ? '“Alexa, ¿cuándo llega mi bus?”' : '“Alexa, when is my bus?”',
    subtitle: props.loc === 'es' ? 'El L4 está entrando en tu parada.' : 'The L4 is pulling into your stop.',
  },
])
/**
 * One label at a time: the focused building's. While its card is open the
 * card already names it, so only the live extras (bus badges, Alexa) remain.
 */
const shown = computed(() => {
  const ids: string[] = []
  if (!props.selectedId && focusedId.value) ids.push(focusedId.value)
  if (busPinsOn.value) ids.push(...BUS_LINES.map((_, i) => `bus-${i}`))
  if (speaking.value && isFocus('bus-salamanca-alexa')) ids.push('speech-alexa')
  return ids
})
/** pins never slide under the site header / HUD: clamp instead of hiding */
const pinTop = ref(130)

let api: { select: (id: string | null) => void, setTod: (m: TodMode) => void, sound: (on: boolean) => void } | null = null
watch(() => props.selectedId, id => api?.select(id))
watch(() => props.tod, m => api?.setTod(m))
watch(() => props.sound, on => api?.sound(on))

onMounted(() => {
  const host = hostRef.value!
  // fog starts just behind the focused building: neighbours and the skyline fade into haze
  const stage = createStage(host, { shadowSize: 16, fov: 38, fogNear: 16, fogFar: 42, mood: 'calm' })
  const { scene, camera, renderer } = stage
  const fog = scene.fog as THREE.Fog
  stage.setTod(props.tod)
  // the site's dark theme gets a slightly dimmer sky and exposure
  const root = document.documentElement
  const syncTheme = () => stage.setDim(root.classList.contains('dark') ? 1 : 0)
  syncTheme()
  const themeObserver = new MutationObserver(syncTheme)
  themeObserver.observe(root, { attributes: true, attributeFilter: ['class'] })
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
  const sfx = new CitySfx()
  const rand = seeded(777)
  const fx = new THREE.Group()
  scene.add(fx)
  const statics = new THREE.Group()
  const crowd = new Crowd(100)
  scene.add(crowd.group)

  // ---------- ground & street ----------
  statics.add(box(LEN + 40, 0.1, 60, mat('b9c7a3', { rough: 1 }), MID, -0.05, 0, false))
  statics.add(box(LEN, 0.02, 2, groundMat('asphalt'), MID, 0.01, 0, false))
  const sidewalkM = groundMat('pavers')
  const lotM = groundMat('concrete')
  const grassM = groundMat('grass')
  const pathM = groundMat('path', 1)
  const seats: { x: number, z: number, yaw: number }[] = []
  const chatSpots: { x: number, z: number }[] = []
  const fountains = new FountainJets(240)
  scene.add(fountains.mesh)
  const addBench = (x: number, z: number, yaw: number) => {
    const b = makeBench()
    b.position.set(x, 0.06, z)
    b.rotation.y = yaw
    statics.add(b)
    seats.push({ x, z, yaw })
  }
  const curbM = mat('9ca3af')
  for (const s of [1, -1]) {
    statics.add(box(LEN, 0.08, 0.46, sidewalkM, MID, 0.04, s * 1.27, false))
    statics.add(box(LEN, 0.09, 0.07, curbM, MID, 0.045, s * 1.015, false))
  }
  const paint = decalMat('f8fafc', 1, { rough: 0.7 })
  const yellow = decalMat('facc15', 1, { rough: 0.7 })
  for (let x = X_MIN + 0.4; x < X_MAX; x += 0.9) {
    if (CROSSINGS.some(c => Math.abs(x - c) < 0.9)) continue
    statics.add(slab(0.45, 0.05, yellow, x, 0.021, 0))
  }
  const signals = CROSSINGS.map((cx, i) => {
    for (let k = -3; k <= 3; k++) statics.add(slab(0.7, 0.14, paint, cx, 0.021, k * 0.27))
    statics.add(slab(0.06, 0.95, paint, cx - 0.62, 0.021, 0.5))
    statics.add(slab(0.06, 0.95, paint, cx + 0.62, 0.021, -0.5))
    const m = makeSignalMats()
    for (const s of [1, -1]) {
      const pole = makeTrafficLight(m)
      pole.position.set(cx - s * 0.6, 0.08, s * 1.42)
      pole.rotation.y = Math.PI / 2
      statics.add(pole)
    }
    return { x: cx, m, offset: i * 6 }
  })
  let pk = 0
  for (let x = X_MIN + 2; x < X_MAX; x += SPACING / 2) {
    for (const s of [1, -1]) {
      const kind = pk++ % 3
      if (CROSSINGS.some(c => Math.abs(c - x) < 0.8) || STOPS.some(st => Math.abs(st.x - x) < 0.9 && s < 0)) continue
      const o = kind === 0 ? makeLamp() : kind === 1 ? makeStreetTree(rand) : rand() < 0.5 ? makeBin() : makeHydrant()
      o.position.set(x + (s > 0 ? SPACING / 4 : 0), 0.08, s * 1.42)
      o.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2
      statics.add(o)
    }
  }

  // ---------- north side: project buildings ----------
  const buildings: ProjectBuilding[] = []
  cityBuildings.forEach((p, i) => {
    const x = xOf(i)
    statics.add(box(3.4, 0.06, 3, lotM, x, 0.03, LOT_Z, false))
    const b = buildProjectBuilding(p, i + 3)
    b.group.position.set(x, 0, LOT_Z)
    scene.add(b.group)
    buildings.push(b)
    // alley garden between neighbours
    const ax = x + SPACING / 2
    statics.add(box(1.7, 0.06, 3, grassM, ax, 0.03, LOT_Z, false))
    statics.add(slab(0.3, 3, pathM, ax, 0.061, LOT_Z))
    const t = makeTree(rand, 0.9)
    t.position.set(ax - 0.45, 0.06, LOT_Z - 0.6)
    statics.add(t)
    for (let k = 0; k < 2; k++) {
      const bush = makeBush(rand)
      bush.position.set(ax + (k ? 0.5 : -0.5), 0.06, -1.75)
      statics.add(bush)
    }
    if (i % 3 === 1) addBench(ax + 0.45, LOT_Z + 0.4, -Math.PI / 2)
    if (i % 4 === 2) {
      const rack = makeBikeRack(rand)
      rack.position.set(ax + 0.45, 0.06, LOT_Z - 0.6)
      statics.add(rack)
    }
  })
  // skyline behind: low, hazy blocks (atlas facades → a couple of draw calls)
  // that frame the projects without competing with them
  // two rows: the far one is mostly a silhouette in the haze (atmospheric depth)
  for (const row of [0, 1]) {
    for (let x = X_MIN - 6 + row * 1.4; x < X_MAX + 6; x += 2.6 + rand() * 1.2) {
      const f = makeFillerBuilding(rand, 2.3 + rand() * 0.8, 2, (row ? 2.4 : 1.5) + rand() * 1.7, { awning: false, balconies: false, backdrop: true })
      f.position.set(x, 0, row ? -15.5 - rand() * 2.5 : -9.8 - rand() * 2)
      statics.add(f)
    }
  }
  for (const x of [X_MIN + 2, X_MIN + 5.5, X_MAX - 5.5, X_MAX - 2]) {
    statics.add(box(3, 0.06, 3, lotM, x, 0.03, LOT_Z, false))
    const f = makeFillerBuilding(rand, 2, 1.8, 1.5 + rand() * 2)
    f.position.set(x, 0.06, LOT_Z)
    statics.add(f)
  }

  // ---------- south side: neighbourhood ----------
  // low gardens/plazas face each project (keeps the camera's view clear),
  // small houses sit opposite the alleys
  const kids: { i: number, x: number, z: number, phase: number }[] = []
  const southLot = (cx: number, w: number, kind: 'plaza' | 'playground' | 'garden' | 'house') => {
    const cz = 3.1
    if (kind === 'house') {
      statics.add(box(w - 0.1, 0.06, 3, lotM, cx, 0.03, cz, false))
      // kept low: they sit between the camera and the street
      const f = makeFillerBuilding(rand, Math.min(1.7, w - 0.3), 1.4, 0.55 + rand() * 0.3, { balconies: false, awning: false })
      f.position.set(cx, 0.06, cz + 0.3)
      f.rotation.y = Math.PI
      statics.add(f)
      statics.add(box(w - 0.3, 0.14, 0.12, mat('3e7c4f'), cx, 0.13, 1.72))
      return
    }
    statics.add(box(w - 0.1, 0.06, 3, kind === 'plaza' ? groundMat('plaza') : grassM, cx, 0.03, cz, false))
    if (kind === 'plaza') {
      statics.add(cyl(0.7, 0.75, 0.16, mat('a8a29e'), 24, cx, 0.14, cz))
      statics.add(cyl(0.62, 0.62, 0.02, waterMat('38bdf8'), 24, cx, 0.22, cz))
      statics.add(cyl(0.07, 0.09, 0.36, mat('a8a29e'), 10, cx, 0.36, cz))
      statics.add(sphere(0.1, mat('cbd5e1', { rough: 0.3, metal: 0.4 }), cx, 0.56, cz, 10))
      fountains.add(cx, 0.6, cz, 0.34, 0.5)
      for (const dx of [-1.2, 1.2]) addBench(cx + dx, cz, dx > 0 ? -Math.PI / 2 : Math.PI / 2)
      chatSpots.push({ x: cx + 0.2, z: cz + 0.95 })
    }
    else if (kind === 'playground') {
      // muted play colours: the foreground shouldn't out-shout the projects
      statics.add(slab(1.4, 1.2, decalMat('d9bf7a', 1), cx, 0.061, cz))
      statics.add(box(0.3, 0.5, 0.3, mat('5577aa'), cx - 0.5, 0.31, cz + 0.2))
      const slide = box(0.22, 0.03, 0.8, mat('d4ad48'), cx - 0.5, 0.31, cz - 0.25)
      slide.rotation.x = 0.55
      statics.add(slide)
      statics.add(box(1.0, 0.04, 0.04, mat('b85450'), cx + 0.5, 0.78, cz))
      for (let k = 0; k < 3; k++) kids.push({ i: crowd.add(rand), x: cx + 0.2 + k * 0.3, z: cz - 0.3, phase: k * 2 })
    }
    else {
      const fb = makeFlowerBed(1.2, 0.4, rand)
      fb.position.set(cx, 0.06, 2.0)
      statics.add(fb)
      statics.add(slab(0.3, 2.4, pathM, cx, 0.061, cz + 0.2))
    }
    for (let k = 0; k < 2; k++) {
      const t = makeTree(rand, 0.6 + rand() * 0.3)
      t.position.set(cx + (k ? 1 : -1) * (w / 2 - 0.45), 0.06, cz + 0.9 + rand() * 0.4)
      statics.add(t)
    }
  }
  const kinds = ['garden', 'plaza', 'garden', 'playground'] as const
  for (let i = -3; i < N + 3; i++) {
    southLot(xOf(i), 3.2, kinds[((i % 4) + 4) % 4]!)
    southLot(xOf(i) + SPACING / 2, SPACING - 3.2, 'house')
  }
  const stops = STOPS.map((s, k) => {
    const st = makeBusStop(s.id === 'bus-salamanca-alexa' ? 'L4 · L11' : 'L1 · L4', s.id === 'bus-salamanca-alexa' ? '22d3ee' : '0ea5e9')
    st.group.position.set(s.x, 0.06, STOP_Z)
    scene.add(st.group)
    void k
    return { ...s, stop: st }
  })

  scene.add(bakeStatic(statics))
  scene.add(statics)

  // people resting on benches and friends chatting in the squares
  const sitters = seats.filter(() => rand() < 0.65).map(seat => ({ ...seat, i: crowd.add(rand), phase: rand() * 6 }))
  const chatters = chatSpots.flatMap(c => [0, 1, 2].map((k) => {
    const a = (k / 3) * Math.PI * 2 + rand()
    const x = c.x + Math.cos(a) * 0.15
    const z = c.z + Math.sin(a) * 0.15
    return { i: crowd.add(rand), x, z, yaw: Math.atan2(c.x - x, c.z - z), phase: rand() * 6 }
  }))

  // ---------- traffic ----------
  interface Car { g: THREE.Group, len: number, dir: 1 | -1, s: number, v: number, vmax: number, kind: VehicleType, dwell: number, done: Set<number>, braking: boolean, accel: number }
  const cars: Car[] = []
  const PAL = ['ef4444', '2563eb', 'f59e0b', '10b981', 'e5e7eb', '1f2937', '7c3aed', '0891b2']
  const laneZ = (dir: 1 | -1) => dir * 0.5
  function addCar(kind: VehicleType, dir: 1 | -1, s: number) {
    const g = makeVehicle(kind, kind === 'bus' ? 'dc2626' : kind === 'taxi' ? 'facc15' : kind === 'police' ? 'f8fafc' : PAL[Math.floor(rand() * PAL.length)]!, { spin: true })
    g.rotation.y = dir > 0 ? 0 : Math.PI
    scene.add(g)
    const c: Car = { g, len: g.userData.len, dir, s, v: 0, vmax: kind === 'bus' ? 1 : 1.3 + rand() * 0.5, kind, dwell: 0, done: new Set(), braking: false, accel: 0 }
    cars.push(c)
    return c
  }
  // light traffic: enough life, without a car in every shot
  for (let q = 0; q < 5; q++) addCar(q === 2 ? 'taxi' : q === 4 ? 'van' : 'sedan', 1, X_MIN + q * (LEN / 5))
  for (let q = 0; q < 4; q++) addCar(q === 2 ? 'police' : rand() < 0.3 ? 'hatch' : 'sedan', -1, X_MIN + 3 + q * (LEN / 4))
  const buses = [addCar('bus', -1, STOPS[0]!.x + 16), addCar('bus', -1, STOPS[0]!.x - 30)]

  // passengers waiting at both stops
  interface Passenger { i: number, stop: number, state: 'wait' | 'board' | 'gone', x: number, z: number, tx: number, wait: number, phase: number }
  const passengers: Passenger[] = []
  stops.forEach((st, si) => {
    for (let q = 0; q < 2; q++) passengers.push({ i: crowd.add(rand), stop: si, state: 'wait', x: st.x - 0.3 + q * 0.4, z: STOP_Z - 0.03, tx: 0, wait: 0, phase: rand() * 6 })
  })
  const alighters = Array.from({ length: 3 }, () => ({ i: crowd.add(rand), active: false, x: 0, z: 0, t: 0, phase: rand() * 6 }))

  function onBusArrive(si: number, bus: Car, env: CityEnv) {
    const doorX = bus.s - BUS_DOOR
    const waiting = passengers.find(p => p.stop === si && p.state === 'wait')
    if (waiting) {
      waiting.state = 'board'
      waiting.tx = doorX
    }
    const a = alighters.find(x => !x.active)
    if (a) {
      a.active = true
      a.x = doorX
      a.z = -0.72
      a.t = 0
    }
    if (stops[si]!.id === 'bus-salamanca-alexa') {
      if (env.selectedId === 'bus-salamanca-alexa' || cityBuildings[props.index]?.id === 'bus-salamanca-alexa') env.sfx.chime()
    }
    else if (env.selectedId === 'bus-salamanca-web') env.sfx.horn()
  }

  function updateCars(env: CityEnv) {
    let alexaBus = false
    for (const c of cars) {
      let vt = c.vmax
      c.braking = false
      if (c.kind === 'police') {
        c.g.userData.siren = !!env.alarmId
        c.vmax = env.alarmId ? 2.2 : 1.4
      }
      const front = c.s + c.dir * c.len / 2
      for (const sg of signals) {
        const toStop = (sg.x - c.dir * 0.65 - front) * c.dir
        const state = carLight(env.t, sg.offset)
        if (state !== 'green' && toStop > -0.05 && toStop < 4 && (state === 'red' || toStop > 0.5)) {
          vt = Math.min(vt, Math.max(0, toStop - 0.04) * 1.6)
          c.braking = true
        }
      }
      if (c.kind === 'bus' && c.dir === -1) {
        stops.forEach((st, si) => {
          const to = c.s - (st.x + BUS_DOOR)
          if (to > 0 && to < 1.3 && !c.done.has(si)) vt = Math.min(vt, to * 1.4 + 0.02)
          if (to <= 0.03 && to > -0.25 && !c.done.has(si)) {
            c.done.add(si)
            c.dwell = 3.6
            onBusArrive(si, c, env)
          }
          if (st.id === 'bus-salamanca-alexa' && to > -0.3 && to < 0.8) alexaBus = true
        })
        if (c.s < STOPS[STOPS.length - 1]!.x - 4 || c.s > STOPS[0]!.x + 8) c.done.clear()
      }
      if (c.dwell > 0) {
        c.dwell -= env.dt
        vt = 0
      }
      for (const o of cars) {
        if (o === c || o.dir !== c.dir) continue
        let ahead = (o.s - c.s) * c.dir
        if (ahead < 0) ahead += LEN + 8
        if (ahead > 3) continue
        const gap = ahead - (c.len + o.len) / 2
        vt = Math.min(vt, Math.max(0, gap - 0.22) * 1.3)
        if (gap < 0.6) c.braking = true
      }
      if (env.siren && Math.abs(env.siren.x - c.s) < 2.4) {
        vt *= 0.2
        c.braking = true
      }
      const acc = vt > c.v ? 1.1 : 3.5
      const vPrev = c.v
      c.v += THREE.MathUtils.clamp(vt - c.v, -acc * env.dt, acc * env.dt)
      c.accel += ((c.v - vPrev) / Math.max(env.dt, 1e-3) - c.accel) * Math.min(1, env.dt * 8)
      if (c.v < 0.001) c.v = 0
      c.s += c.dir * c.v * env.dt
      if (c.s > X_MAX + 4) c.s = X_MIN - 4
      if (c.s < X_MIN - 4) c.s = X_MAX + 4
      c.g.position.set(c.s, 0, laneZ(c.dir))
      animateVehicle(c.g, env, c.v, c.braking || c.v < 0.05, { accel: c.accel })
    }
    return alexaBus
  }

  function updatePassengers(env: CityEnv) {
    for (const p of passengers) {
      if (p.state === 'wait') crowd.set(p.i, p.x, 0.08, p.z, 0, 0)
      else if (p.state === 'board') {
        const dx = p.tx - p.x
        const dz = -0.72 - p.z
        const d = Math.hypot(dx, dz)
        if (d < 0.05) {
          p.state = 'gone'
          p.wait = 6 + rand() * 8
          crowd.hide(p.i)
          continue
        }
        const st = Math.min(d, 0.45 * env.dt)
        p.x += (dx / d) * st
        p.z += (dz / d) * st
        crowd.walk(p.i, p.x, 0.08, p.z, Math.atan2(dx, dz), env.t, p.phase, 0.45)
      }
      else {
        p.wait -= env.dt
        if (p.wait <= 0) {
          p.state = 'wait'
          p.x = stops[p.stop]!.x - 0.3 + rand() * 0.6
          p.z = STOP_Z - 0.03
        }
      }
    }
    for (const a of alighters) {
      if (!a.active) {
        crowd.hide(a.i)
        continue
      }
      a.t += env.dt
      if (a.t < 1.2) a.z = THREE.MathUtils.lerp(-0.72, -SW, a.t / 1.2)
      else a.x -= 0.4 * env.dt
      crowd.walk(a.i, a.x, 0.08, a.z, a.t < 1.2 ? Math.PI : -Math.PI / 2, env.t, a.phase, 0.4)
      if (a.t > 7) a.active = false
    }
  }

  // ---------- pedestrians ----------
  interface Ped { i: number, side: 1 | -1, s: number, dir: 1 | -1, speed: number, phase: number, jz: number, cross: null | { x: number, u: number }, cool: number }
  const peds: Ped[] = []
  for (let q = 0; q < 24; q++) {
    peds.push({ i: crowd.add(rand), side: q % 2 ? 1 : -1, s: X_MIN + rand() * LEN, dir: rand() < 0.5 ? 1 : -1, speed: 0.28 + rand() * 0.2, phase: rand() * 6, jz: (rand() - 0.5) * 0.2, cross: null, cool: 0 })
  }
  function updatePeds(env: CityEnv) {
    for (const p of peds) {
      let moving = true
      if (p.cross) {
        const sg = signals.find(s => s.x === p.cross!.x)!
        if (p.cross.u === 0 && !walkPhase(env.t, sg.offset)) moving = false
        if (moving) {
          p.cross.u = Math.min(1, p.cross.u + (p.speed * env.dt) / 2.5)
          const z = THREE.MathUtils.lerp(p.side * SW, -p.side * SW, p.cross.u)
          crowd.walk(p.i, p.cross.x, 0.08, z, p.side > 0 ? Math.PI : 0, env.t, p.phase, p.speed)
          if (p.cross.u >= 1) {
            p.side = -p.side as 1 | -1
            p.s = p.cross.x
            p.cross = null
            p.cool = 4
          }
        }
        else crowd.set(p.i, p.cross.x, 0.08, p.side * SW, p.side > 0 ? Math.PI : 0, 0)
        continue
      }
      p.s += p.dir * p.speed * env.dt
      p.cool -= env.dt
      if (p.s > X_MAX - 1) p.dir = -1
      if (p.s < X_MIN + 1) p.dir = 1
      if (p.cool <= 0) {
        const cx = CROSSINGS.find(c => Math.abs(c - p.s) < 0.05)
        if (cx !== undefined) {
          if (rand() < 0.45) {
            p.cross = { x: cx, u: 0 }
            p.s = cx
          }
          else p.cool = 2
        }
      }
      crowd.walk(p.i, p.s, 0.08, p.side * SW + p.jz, p.dir > 0 ? Math.PI / 2 : -Math.PI / 2, env.t, p.phase, p.speed)
    }
    for (const st of sitters) crowd.sit(st.i, st.x, 0.1725, st.z, st.yaw, env.t, st.phase)
    for (const ch of chatters) crowd.chat(ch.i, ch.x, 0.08, ch.z, ch.yaw, env.t, ch.phase)
    for (const kid of kids) {
      const bounce = Math.abs(Math.sin(env.t * 3 + kid.phase)) * 0.12
      crowd.set(kid.i, kid.x, 0.08 + bounce, kid.z, env.t + kid.phase, Math.sin(env.t * 8 + kid.phase) * 0.5, 0.7)
    }
  }

  // ---------- sky ----------
  const cloudLayer = new CloudLayer(8, { x0: X_MIN - 10, x1: X_MAX + 10, z0: -26, z1: -12, y0: 9, y1: 13 }, 8)
  scene.add(cloudLayer.group)
  // provider clouds stay out of the way until a project (or a cloud) is
  // selected: then only the clouds it runs on drift in beside the building
  const providers: ProviderCloud[] = cloudDefs.map((c, n) => {
    const pc = makeProviderCloud(c, c.subtitle[props.loc] ?? c.subtitle.en, n + 5)
    // tiny but visible at start, so its shaders are compiled with the rest
    pc.group.scale.setScalar(0.001)
    scene.add(pc.group)
    return pc
  })
  const cloudScale = providers.map(() => 0)
  let activeClouds: string[] = []
  const links = new LinkBeams()
  scene.add(links.mesh)
  const birdCenter = new THREE.Vector3()
  const birds = new Birds(5, birdCenter, 7)
  scene.add(birds.group)

  // soft key light that follows the camera: the focused building is the hero
  // (no shadows: one extra light, no extra pass). A short range keeps it on
  // the facade and the pavement instead of the lots behind.
  const key = new THREE.SpotLight(0xfff0dc, 0, 13, 0.42, 0.85, 1)
  key.castShadow = false
  scene.add(key, key.target)
  const keyDay = new THREE.Color(0xfff0dc)
  const keyNight = new THREE.Color(0xffd9a8)

  // ---------- security: robbers come out of the alleys ----------
  scene.updateMatrixWorld(true)
  const sites: SecureSite[] = buildings.filter(b => b.project.secure).map((b) => {
    const x = b.group.position.x
    const ent = b.group.localToWorld(b.entrance.clone()).setY(0.08)
    const alleyX = x + SPACING / 2
    return {
      id: b.project.id,
      title: b.project.title,
      route: [new THREE.Vector3(alleyX, 0.08, -6), new THREE.Vector3(alleyX, 0.08, -SW), new THREE.Vector3(x, 0.08, -SW), ent],
    }
  })
  const planPolice: PolicePlanner = (R) => {
    const from = R.x + 16
    return {
      drive: [new THREE.Vector3(from, 0, 0), new THREE.Vector3(R.x + 0.9, 0, 0), new THREE.Vector3(R.x, 0, -0.62)],
      exit: [new THREE.Vector3(R.x - 1.2, 0, 0), new THREE.Vector3(R.x - 30, 0, 0)],
    }
  }
  // robbers only ever target the building in focus (never yank the camera
  // somewhere else), and none start while a card is being read
  const security = new Security(scene, sites, e => emit('security', e), planPolice)

  // P2P packets only hop to the neighbours around the aMule building
  const p2p = buildings.find(b => b.project.specialty === 'p2p')
  const peers = buildings
    .filter(b => !p2p || Math.abs(b.group.position.x - p2p.group.position.x) <= SPACING * 2.1)
    .map(b => b.group.localToWorld(b.anchor.clone()))
  const env: CityEnv = { t: 0, dt: 0, night: stage.night(), selectedId: props.selectedId, hoveredId: null, alarmId: null, sfx, peers, fx, siren: null, crowd, glow: 0.72 }

  // ---------- camera ----------
  let camX = xOf(props.index) - 12
  let drag = 0
  let zoom = props.selectedId ? 1 : 0
  const viewOff = { x: 0, y: 0 }
  const look = new THREE.Vector3()
  const sunFocus = new THREE.Vector3()

  // link endpoints: just under the label, capped so links from tall towers start in shot
  const anchorOf = (id: string) => {
    const b = buildings.find(x => x.project.id === id)
    return b ? b.group.localToWorld(b.anchor.clone().setY(Math.min(b.anchor.y - 0.3, 4.5))) : null
  }
  // phones have no room for the provider clouds next to the card: the card's
  // "Runs on" chips tell the story there
  let cloudsOn = true
  function setLinks(id: string | null) {
    const list: { from: THREE.Vector3, to: THREE.Vector3, color: string }[] = []
    const cloudPort = (infra: string) => (cloudsOn ? providers.find(pc => pc.project.id === `cloud-${infra}`)?.port ?? null : null)
    const portOf = (infra: string) => (infra === 'homelab' ? anchorOf('homelab') : cloudPort(infra))
    const p = cityBuildings.find(x => x.id === id)
    if (p) {
      for (const infra of p.runsOn) {
        const from = anchorOf(p.id)
        const to = portOf(infra)
        if (from && to) list.push({ from, to, color: p.color })
      }
      if (p.id === 'homelab') {
        for (const h of hostedOn('homelab')) {
          const from = anchorOf(h.id)
          const to = anchorOf('homelab')
          if (from && to) list.push({ from, to, color: h.color })
        }
      }
    }
    const cloud = cloudsOn ? providers.find(pc => pc.project.id === id) : undefined
    if (cloud) {
      for (const h of hostedOn(cloud.project.runsOn[0]!)) {
        const from = anchorOf(h.id)
        if (from) list.push({ from, to: cloud.port, color: h.color })
      }
    }
    links.set(list)
  }
  function select(id: string | null) {
    env.selectedId = id
    // the clouds this selection runs on (or the selected cloud itself)
    const p = cityBuildings.find(x => x.id === id)
    activeClouds = providers
      .map(pc => pc.project.id)
      .filter(cid => cid === id || !!p?.runsOn.some(r => `cloud-${r}` === cid))
    setLinks(id)
    if (id) sfx.whoosh()
  }

  // ---------- input ----------
  const pickTargets = [security.hitTarget, ...buildings.map(b => b.group), ...providers.map(p => p.group)]
  const idOf = (o: THREE.Object3D | null) => {
    while (o) {
      if (o.userData.robber) return 'robber'
      if (o.userData.projectId) return o.userData.projectId as string
      o = o.parent
    }
    return null
  }
  let down: { x: number, y: number } | null = null
  let moved = 0
  const el = renderer.domElement
  const pxToWorld = () => SPACING / 140 // ~140 px of drag moves one building
  function onDown(ev: PointerEvent) {
    down = { x: ev.clientX, y: ev.clientY }
    moved = 0
    el.setPointerCapture(ev.pointerId)
    if (!sfx.enabled && props.sound) sfx.enable()
  }
  function onMove(ev: PointerEvent) {
    if (!down) {
      if (ev.pointerType === 'mouse') {
        const id = idOf(stage.pick(ev, pickTargets)?.object ?? null)
        env.hoveredId = id && id !== 'robber' ? id : null
        host.style.cursor = id ? 'pointer' : 'grab'
      }
      return
    }
    const dx = ev.clientX - down.x
    moved = Math.max(moved, Math.abs(dx), Math.abs(ev.clientY - down.y))
    if (moved > 6 && !env.selectedId) drag = THREE.MathUtils.clamp(-dx * pxToWorld(), -xOf(props.index) - 2, xOf(N - 1) - xOf(props.index) + 2)
  }
  function onUp(ev: PointerEvent) {
    if (!down) return
    down = null
    if (moved > 6) {
      if (drag) {
        const target = Math.round((xOf(props.index) + drag) / SPACING)
        drag = 0
        emit('update:index', THREE.MathUtils.clamp(target, 0, N - 1))
      }
      return
    }
    const id = idOf(stage.pick(ev, pickTargets)?.object ?? null)
    if (id === 'robber') {
      security.tryCatch(env)
      return
    }
    if (id) {
      sfx.click()
      const i = idxOf(id)
      if (i >= 0) emit('update:index', i)
      emit('select', id)
    }
    else if (env.selectedId) emit('select', null)
  }
  let wheelLock = 0
  function onWheel(ev: WheelEvent) {
    ev.preventDefault()
    const d = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY
    if (Math.abs(d) < 8 || performance.now() < wheelLock) return
    wheelLock = performance.now() + 420
    const next = THREE.MathUtils.clamp(props.index + (d > 0 ? 1 : -1), 0, N - 1)
    if (next !== props.index) {
      emit('update:index', next)
      if (env.selectedId) emit('select', cityBuildings[next]!.id)
    }
  }
  el.addEventListener('pointerdown', onDown)
  el.addEventListener('pointermove', onMove)
  el.addEventListener('pointerup', onUp)
  el.addEventListener('pointercancel', onUp)
  el.addEventListener('wheel', onWheel, { passive: false })
  host.style.cursor = 'grab'

  // intro: buildings rise
  buildings.forEach(b => b.group.scale.set(1, 0.001, 1))
  const anchorW = new THREE.Vector3()
  const busPin = new THREE.Vector3()
  const alexaB = buildings.find(b => b.project.id === 'bus-salamanca-alexa')
  // how tall each building reads (its label anchor): tall ones get a wider shot
  const heights = buildings.map(b => b.anchor.y)
  let heroH = heights[props.index] ?? 3
  let readySent = false

  stage.start((dt, t) => {
    env.t = t
    env.dt = dt
    env.night = stage.night()
    const still = reducedMotion.matches

    buildings.forEach((b, i) => {
      const start = 0.3 + Math.abs(i - props.index) * 0.12
      if (b.group.scale.y < 1) {
        const u = still ? 1 : THREE.MathUtils.clamp((t - start) / 1.1, 0, 1)
        b.group.scale.y = u >= 1 ? 1 : Math.max(0.001, 1 - Math.pow(1 - u, 3) + Math.sin(u * Math.PI) * 0.06)
      }
      // only animate buildings near the camera (performance); the one in
      // front of the camera is the hero, its neighbours step back a little
      const dx = Math.abs(b.group.position.x - camX)
      if (dx < SPACING * 3) {
        b.state.focus = THREE.MathUtils.clamp(1 - (dx - SPACING * 0.15) / (SPACING * 0.7), 0, 1)
        b.update(env)
      }
    })
    updateFillers(env)
    updateLamps(env)
    updateVehicleShared(env)
    updateWater(t)
    fountains.update(env)
    updateBuildingsShared(env)
    for (const s of stops) s.stop.update(env)
    for (const s of signals) setSignal(s.m, carLight(t, s.offset))
    const alexaBus = updateCars(env)
    if (alexaBus !== speaking.value) speaking.value = alexaBus
    if (alexaB) alexaB.state.speaking = alexaBus
    updatePeds(env)
    updatePassengers(env)
    crowd.commit()
    security.focus = env.selectedId ? null : (cityBuildings[props.index]?.id ?? null)
    security.update(env)
    cloudLayer.update(env)
    const { w, h } = stage.size()
    const wide = w >= 640
    if (wide !== cloudsOn) {
      cloudsOn = wide
      setLinks(env.selectedId)
    }
    // the selection's provider clouds drift in beside the building, side by
    // side in the gap between it and the card; the others shrink away
    let slot = 0
    const cloudSize = activeClouds.length > 1 ? 0.42 : 0.5
    providers.forEach((pc, n) => {
      const on = cloudsOn && activeClouds.includes(pc.project.id)
      const s = cloudScale[n]! + ((on ? cloudSize : 0) - cloudScale[n]!) * (still ? 1 : Math.min(1, dt * 3))
      cloudScale[n] = s
      pc.group.visible = s > 0.01
      if (!pc.group.visible) return
      pc.group.scale.setScalar(s)
      if (on) {
        pc.home.set(camX + 2.0 + slot * 1.7, 2.9 + (slot % 2) * 0.3, -7.5)
        slot++
      }
      pc.update(env)
    })
    links.update(env)
    birdCenter.set(camX, 0, -4)
    birds.update(env)

    // carousel camera: spring toward the focused building, lift while
    // travelling, pull back for tall buildings so roof + label stay in shot
    const goal = xOf(props.index) + drag
    const k = 1 - Math.exp(-dt * 3.2)
    const dist = goal - camX
    camX += dist * k
    // phones zoom in less: the building has to fit above the bottom-sheet card
    zoom += ((env.selectedId ? (wide ? 1 : 0.4) : 0) - zoom) * (1 - Math.exp(-dt * 2.5))
    heroH += ((heights[props.index] ?? 3) - heroH) * k
    const tall = THREE.MathUtils.clamp((heroH - 3.4) / 4, 0, 1)
    const sway = still ? 0 : Math.sin(t * 0.25) * 0.35 * (1 - zoom * 0.6)
    const lift = Math.min(2.5, Math.abs(dist) * 0.12)
    camera.position.set(
      camX + THREE.MathUtils.lerp(2.6, 1.8, zoom) + sway,
      THREE.MathUtils.lerp(5.4, 3.6, zoom) + lift + tall * THREE.MathUtils.lerp(1.4, 1.2, zoom),
      THREE.MathUtils.lerp(11.5, 7.4, zoom) + tall * THREE.MathUtils.lerp(3, 2.4, zoom),
    )
    look.set(camX + sway * 0.3, THREE.MathUtils.lerp(1.9, 2.0, zoom) + tall * 1.2, LOT_Z + 0.2)
    camera.lookAt(look)
    // haze starts right behind the hero, whatever the camera distance
    const depth = camera.position.z - LOT_Z
    fog.near = depth + 1.5
    fog.far = depth + 23
    // keep the selected building clear of the card (side panel / bottom sheet)
    const tx = env.selectedId && wide ? 210 : 0
    const ty = env.selectedId && !wide ? h * 0.27 : 0
    viewOff.x += (tx - viewOff.x) * Math.min(1, dt * 4)
    viewOff.y += (ty - viewOff.y) * Math.min(1, dt * 4)
    if (!tx && !ty && Math.abs(viewOff.x) < 0.5 && Math.abs(viewOff.y) < 0.5) camera.clearViewOffset()
    else camera.setViewOffset(w, h, viewOff.x, viewOff.y, w, h)
    stage.aimSun(sunFocus.set(camX, 0, -1))

    // key light on the hero: subtle by day, a warm floodlight at night
    const night = env.night
    key.intensity = (0.75 + night * 1.6) * 16
    key.color.copy(keyDay).lerp(keyNight, night)
    key.position.set(camX + 1.4, 5.5 + heroH * 0.45, 5.5)
    key.target.position.set(camX, Math.min(heroH, 6) * 0.35, LOT_Z)

    const pinsApi = pinsRef.value
    if (pinsApi) {
      // below the site header (desktop) / the HUD card (phones)
      pinTop.value = wide ? 150 : 236
      for (const b of buildings) {
        b.group.localToWorld(anchorW.copy(b.anchor))
        const p = stage.project(anchorW)
        pinsApi.place(b.project.id, p.x, p.y, p.visible)
      }
      buses.forEach((bus, i) => {
        busPin.copy(bus.g.position).setY(0.75)
        const p = stage.project(busPin)
        pinsApi.place(`bus-${i}`, p.x, p.y, p.visible && busPinsOn.value)
      })
      if (alexaB) {
        alexaB.group.localToWorld(anchorW.copy(alexaB.anchor).setY(alexaB.anchor.y + 0.9))
        const p = stage.project(anchorW)
        pinsApi.place('speech-alexa', p.x, p.y, p.visible && speaking.value && isFocus('bus-salamanca-alexa'))
      }
    }
    if (!readySent && t > 0.2) {
      readySent = true
      emit('ready')
    }
  })

  if (import.meta.dev) {
    (window as unknown as { __city: unknown }).__city = {
      info: renderer.info,
      robber: () => (security.visible ? stage.project(security.position(new THREE.Vector3()).setY(0.25)) : null),
      police: () => security.policePosition(new THREE.Vector3()),
    }
  }

  api = {
    select,
    setTod: m => stage.setTod(m),
    sound: (on) => {
      if (on) sfx.enable()
      else sfx.disable()
    },
  }
  if (props.selectedId) select(props.selectedId)

  onBeforeUnmount(() => {
    themeObserver.disconnect()
    el.removeEventListener('pointerdown', onDown)
    el.removeEventListener('pointermove', onMove)
    el.removeEventListener('pointerup', onUp)
    el.removeEventListener('pointercancel', onUp)
    el.removeEventListener('wheel', onWheel)
    sfx.dispose()
    stage.dispose()
    clearKitCaches()
    clearBuildingCaches()
    api = null
  })
})

function onPinSelect(id: string) {
  const i = cityBuildings.findIndex(p => p.id === id)
  if (i >= 0) emit('update:index', i)
  emit('select', id)
}
</script>

<template>
  <div class="relative h-full w-full">
    <div ref="hostRef" class="absolute inset-0" />
    <!-- soft vignette + top shade: keeps the eye on the centred building and the HUD legible -->
    <div class="street-grade pointer-events-none absolute inset-0" aria-hidden="true" />
    <CityPins
      ref="pinsRef"
      :pins="pins"
      :shown="shown"
      :selected-id="null"
      :hero-id="selectedId ? null : focusedId"
      :clamp-top="pinTop"
      @select="onPinSelect"
    />
  </div>
</template>

<style scoped>
.street-grade {
  background:
    radial-gradient(120% 90% at 50% 58%, transparent 50%, rgb(10 16 34 / 0.24) 100%),
    linear-gradient(to bottom, rgb(10 16 34 / 0.14), transparent 22%);
}
:global(.dark) .street-grade {
  background:
    radial-gradient(120% 90% at 50% 58%, transparent 42%, rgb(3 6 18 / 0.42) 100%),
    linear-gradient(to bottom, rgb(3 6 18 / 0.28), transparent 24%);
}
</style>

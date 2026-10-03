<script setup lang="ts">
/**
 * Map-style 3D city of projects.
 * 10×10 grid of 3-unit cells with two avenues each way (a "#" layout).
 * Buildings only sit on lots facing a road (never on the road or the
 * crossing), corners become parks/plazas/playgrounds.
 * Traffic follows lanes, turns with arcs and obeys traffic lights; buses loop
 * the centre block and stop at the Bus Salamanca station and the Alexa stop;
 * pedestrians walk a sidewalk graph and only cross on green. Above the city
 * float the hosting providers; selecting a building shows its data flowing up.
 */
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { cityBuildings, clouds as cloudDefs, hostedOn } from './cityData'
import {
  Crowd, bakeStatic, box, clearKitCaches, cyl, decalMat, makeBench, makeBikeRack, makeBin, makeBusStop, makeBush,
  makeFillerBuilding, makeFlowerBed, makeHydrant, makeLamp, makeSignalMats, makeStreetTree, makeTrafficLight, makeTree,
  makeVehicle, mat, seeded, setSignal, slab, sphere, updateFillers, updateLamps, animateVehicle, groundMat, waterMat,
  updateWater, updateVehicleShared,
  type CityEnv, type LightState, type SignalMats, type VehicleType,
} from './kit'
import { buildProjectBuilding, clearBuildingCaches, updateBuildingsShared, type ProjectBuilding } from './buildings'
import { Birds, CloudLayer, FountainJets, LinkBeams, makeProviderCloud, type ProviderCloud } from './infra'
import { createStage, easeInOut, type TodMode } from './stage'
import { Security, type PolicePlanner, type SecureSite, type SecurityEvent } from './security'
import { CitySfx } from './sfx'
import type { CityPin, MinimapLayout, MinimapDynamic } from './types'
import CityPins from './CityPins.vue'
import CityMinimap from './CityMinimap.vue'

const props = defineProps<{
  selectedId: string | null
  tod: TodMode
  sound: boolean
  loc: 'en' | 'es'
}>()

const emit = defineEmits<{
  (e: 'select', id: string | null): void
  (e: 'security', ev: SecurityEvent): void
  (e: 'ready'): void
}>()

const hostRef = ref<HTMLElement | null>(null)
const pinsRef = ref<{ place: (id: string, x: number, y: number, v: boolean) => void } | null>(null)
const mapRef = ref<{ update: (d: MinimapDynamic) => void } | null>(null)
const hoveredId = ref<string | null>(null)
const adIndex = ref(0)
const speaking = ref(false)

// ---------------------------------------------------------------------------
// layout
// ---------------------------------------------------------------------------
const CELL = 3
const N = 10
const ROADS = [2, 7]
const EDGE = (N / 2) * CELL // 15
const gw = (i: number) => (i - (N - 1) / 2) * CELL
const ROAD_HALF = 1.0
const SW = 1.25 // sidewalk centre from road centre
const isRoad = (i: number) => ROADS.includes(i)

type Face = '+x' | '-x' | '+z' | '-z'
const FACE_YAW: Record<Face, number> = { '+z': 0, '+x': Math.PI / 2, '-z': Math.PI, '-x': -Math.PI / 2 }

const SLOTS: Record<string, [number, number, Face]> = {
  'hotelier-tools': [4, 3, '-z'],
  'db-secure-authenticator-web': [5, 3, '-z'],
  'opencode-web': [4, 1, '+z'],
  'orca-web': [5, 1, '+z'],
  'evolutionx-cupid': [9, 1, '+z'],
  'amule-nuxt': [1, 4, '+x'],
  'fc-smart-home-hacs': [1, 5, '+x'],
  'aigo-smart': [0, 6, '+z'],
  'homelab': [0, 8, '-z'],
  'markshield': [6, 4, '+x'],
  '720degiro': [8, 4, '-x'],
  'bus-salamanca-web': [4, 6, '+z'],
  'bus-salamanca-alexa': [5, 6, '+z'],
  'hostal-sol-zamora': [4, 8, '-z'],
}
type GardenKind = 'park' | 'plaza' | 'playground'
const CENTRAL_PARK = [[4, 4], [5, 4], [4, 5], [5, 5]]
const cornerKinds: Record<string, GardenKind> = {
  '1,1': 'plaza', '8,8': 'plaza', '6,6': 'playground', '3,8': 'playground', '1,8': 'park',
}
const faceOf = (i: number, j: number): Face | null => (isRoad(j + 1) ? '+z' : isRoad(j - 1) ? '-z' : isRoad(i + 1) ? '+x' : isRoad(i - 1) ? '-x' : null)
const isCorner = (i: number, j: number) => (isRoad(i + 1) || isRoad(i - 1)) && (isRoad(j + 1) || isRoad(j - 1))

/** bus stops on the north pavement of avenue z=7: Alexa first, then the station */
const STOPS = [
  { id: 'bus-salamanca-alexa', x: gw(5) + 0.75 },
  { id: 'bus-salamanca-web', x: gw(4) + 0.75 },
]
const BUS_DOOR = 0.49 // front door offset from the bus centre

// ---------------------------------------------------------------------------
// traffic lights: every intersection cycles NS → EW
// ---------------------------------------------------------------------------
const PHASES: { ns: LightState, ew: LightState, dur: number }[] = [
  { ns: 'green', ew: 'red', dur: 9 },
  { ns: 'yellow', ew: 'red', dur: 2 },
  { ns: 'red', ew: 'red', dur: 1 },
  { ns: 'red', ew: 'green', dur: 9 },
  { ns: 'red', ew: 'yellow', dur: 2 },
  { ns: 'red', ew: 'red', dur: 1 },
]
const CYCLE = PHASES.reduce((a, p) => a + p.dur, 0)
function phaseAt(t: number) {
  let u = ((t % CYCLE) + CYCLE) % CYCLE
  for (const p of PHASES) {
    if (u < p.dur) return { ...p, elapsed: u }
    u -= p.dur
  }
  return { ...PHASES[0]!, elapsed: 0 }
}

// ---------------------------------------------------------------------------
// pins & minimap
// ---------------------------------------------------------------------------
const BUS_LINES = ['L1', 'L4', 'L11']
const busPinsOn = computed(() => props.selectedId === 'bus-salamanca-web' || props.selectedId === 'bus-salamanca-alexa')
const alexa = cityBuildings.find(p => p.id === 'bus-salamanca-alexa')!
const pins = computed<CityPin[]>(() => [
  ...cityBuildings.map(p => ({ id: p.id, title: p.title, subtitle: p.subtitle[props.loc] ?? p.subtitle.en, color: p.color, glyph: p.glyph })),
  ...BUS_LINES.map((l, i) => ({ id: `bus-${i}`, title: `${l} · ${2 + i * 3}'`, color: '0ea5e9', glyph: [], kind: 'bus' as const })),
  {
    id: 'speech-alexa', kind: 'speech' as const, color: alexa.color, glyph: alexa.glyph,
    title: props.loc === 'es' ? '“Alexa, ¿cuándo llega mi bus?”' : '“Alexa, when is my bus?”',
    subtitle: props.loc === 'es' ? 'El L4 está entrando en tu parada.' : 'The L4 is pulling into your stop.',
  },
])
// pair each ad with a far-away partner so two bubbles never overlap
const adPairs: [string, string][] = (() => {
  const ids = cityBuildings.map(p => p.id)
  const pos = (id: string) => SLOTS[id] ?? [0, 0]
  const out: [string, string][] = []
  const used = new Set<string>()
  for (const a of ids) {
    if (used.has(a)) continue
    let best: string | null = null
    let bestD = -1
    for (const b of ids) {
      if (b === a || used.has(b)) continue
      const d = Math.hypot(pos(a)[0] - pos(b)[0], pos(a)[1] - pos(b)[1])
      if (d > bestD) {
        bestD = d
        best = b
      }
    }
    used.add(a)
    if (best) used.add(best)
    out.push([a, best ?? a])
  }
  return out
})()
const shown = computed(() => {
  const ids: string[] = []
  if (props.selectedId) {
    ids.push(props.selectedId)
    if (busPinsOn.value) ids.push(...BUS_LINES.map((_, i) => `bus-${i}`))
  }
  else {
    const pair = adPairs[adIndex.value % adPairs.length]!
    ids.push(...pair)
    if (hoveredId.value) ids.push(hoveredId.value)
  }
  if (speaking.value) ids.push('speech-alexa')
  return ids
})

const mapLayout: MinimapLayout = {
  extent: EDGE,
  roads: ROADS.flatMap(r => [{ x: gw(r), z: 0, w: 2, d: EDGE * 2 }, { x: 0, z: gw(r), w: EDGE * 2, d: 2 }]),
  lots: Object.entries(SLOTS).map(([id, [i, j]]) => {
    const p = cityBuildings.find(b => b.id === id)!
    return { id, x: gw(i), z: gw(j), color: p.color, title: p.title }
  }),
  parks: [
    ...CENTRAL_PARK.map(([i, j]) => ({ x: gw(i!), z: gw(j!) })),
    ...Object.keys(cornerKinds).map(k => k.split(',').map(Number)).map(([i, j]) => ({ x: gw(i!), z: gw(j!) })),
  ],
}

// ---------------------------------------------------------------------------
// scene
// ---------------------------------------------------------------------------
let api: { select: (id: string | null) => void, setTod: (m: TodMode) => void, sound: (on: boolean) => void, panTo: (x: number, z: number) => void } | null = null

watch(() => props.selectedId, id => api?.select(id))
watch(() => props.tod, m => api?.setTod(m))
watch(() => props.sound, on => api?.sound(on))

onMounted(() => {
  const host = hostRef.value!
  const stage = createStage(host, { shadowSize: 24, fogNear: 50, fogFar: 130 })
  const { scene, camera, renderer } = stage
  stage.setTod(props.tod)
  const sfx = new CitySfx()
  const rand = seeded(20260925)
  const fx = new THREE.Group()
  scene.add(fx)

  // ---------- ground, blocks, roads ----------
  const statics = new THREE.Group()
  statics.add(box(EDGE * 2 + 30, 0.1, EDGE * 2 + 30, mat('b9c7a3', { rough: 1 }), 0, -0.05, 0, false))
  const lotM = groundMat('concrete')
  const grassM = groundMat('grass')
  const plazaM = groundMat('plaza')
  const asphalt = groundMat('asphalt')
  const sidewalkM = groundMat('pavers')
  const curbM = mat('9ca3af', { rough: 0.9 })
  const paint = decalMat('f8fafc', 1, { rough: 0.7 })
  const yellowPaint = decalMat('facc15', 1, { rough: 0.7 })
  const pathM = groundMat('path', 1)
  const sandM = decalMat('fcd34d', 1)
  const pad = (x: number, z: number, m: THREE.Material) => statics.add(box(CELL - 0.06, 0.06, CELL - 0.06, m, x, 0.03, z, false))

  // asphalt: full-length vertical roads, horizontal roads split around the crossings (no overlap)
  for (const c of ROADS) statics.add(box(ROAD_HALF * 2, 0.02, EDGE * 2, asphalt, gw(c), 0.01, 0, false))
  for (const r of ROADS) {
    const cuts = [-EDGE, ...ROADS.flatMap(c => [gw(c) - ROAD_HALF, gw(c) + ROAD_HALF]), EDGE]
    for (let k = 0; k < cuts.length; k += 2) {
      const a = cuts[k]!
      const b = cuts[k + 1]!
      statics.add(box(b - a, 0.02, ROAD_HALF * 2, asphalt, (a + b) / 2, 0.01, gw(r), false))
    }
  }
  // sidewalks (1.04..1.5 from the road centre) + curbs (0.98..1.05): no shared faces
  const walkW = 0.46
  const walkC = 1.04 + walkW / 2
  for (const c of ROADS) {
    for (let j = 0; j < N; j++) {
      for (const s of [1, -1]) {
        if (isRoad(j)) {
          for (const s2 of [1, -1]) statics.add(box(walkW, 0.08, walkW, sidewalkM, gw(c) + s * walkC, 0.04, gw(j) + s2 * walkC, false))
        }
        else {
          statics.add(box(walkW, 0.08, CELL, sidewalkM, gw(c) + s * walkC, 0.04, gw(j), false))
          statics.add(box(0.07, 0.09, CELL, curbM, gw(c) + s * 1.015, 0.045, gw(j), false))
        }
      }
    }
  }
  for (const r of ROADS) {
    for (let i = 0; i < N; i++) {
      if (isRoad(i)) continue
      for (const s of [1, -1]) {
        statics.add(box(CELL, 0.08, walkW, sidewalkM, gw(i), 0.04, gw(r) + s * walkC, false))
        statics.add(box(CELL, 0.09, 0.07, curbM, gw(i), 0.045, gw(r) + s * 1.015, false))
      }
    }
  }
  // lane markings, crosswalks and stop lines (decals on the asphalt)
  for (const c of ROADS) {
    for (let z = -EDGE + 0.4; z < EDGE; z += 0.9) {
      if (ROADS.some(r => Math.abs(z - gw(r)) < 1.75)) continue
      statics.add(slab(0.05, 0.45, yellowPaint, gw(c), 0.021, z))
    }
  }
  for (const r of ROADS) {
    for (let x = -EDGE + 0.4; x < EDGE; x += 0.9) {
      if (ROADS.some(c => Math.abs(x - gw(c)) < 1.75)) continue
      statics.add(slab(0.45, 0.05, yellowPaint, x, 0.021, gw(r)))
    }
  }
  for (const c of ROADS) {
    for (const r of ROADS) {
      for (const s of [1, -1]) {
        for (let k = -3; k <= 3; k++) {
          statics.add(slab(0.14, 0.42, paint, gw(c) + k * 0.27, 0.021, gw(r) + s * SW))
          statics.add(slab(0.42, 0.14, paint, gw(c) + s * SW, 0.021, gw(r) + k * 0.27))
        }
        statics.add(slab(0.95, 0.06, paint, gw(c) - s * 0.5, 0.021, gw(r) - s * 1.62))
        statics.add(slab(0.06, 0.95, paint, gw(c) - s * 1.62, 0.021, gw(r) + s * 0.5))
      }
      statics.add(cyl(0.12, 0.12, 0.004, decalMat('52525b', 2), 12, gw(c) + 0.5, 0.021, gw(r) - 0.5))
    }
  }

  // ---------- traffic lights ----------
  const signals: { c: number, r: number, ns: SignalMats, ew: SignalMats, offset: number }[] = []
  ROADS.forEach((c, ci) => ROADS.forEach((r, ri) => {
    const ns = makeSignalMats()
    const ew = makeSignalMats()
    const offset = (ci * 2 + ri) * 3.5
    signals.push({ c, r, ns, ew, offset })
    for (const [sx, sz, axis] of [[1, 1, 'ew'], [-1, -1, 'ew'], [1, -1, 'ns'], [-1, 1, 'ns']] as const) {
      const pole = makeTrafficLight(axis === 'ns' ? ns : ew)
      pole.position.set(gw(c) + sx * 1.42, 0.08, gw(r) + sz * 1.42)
      if (axis === 'ew') pole.rotation.y = Math.PI / 2
      statics.add(pole)
    }
  }))
  const lightFor = (c: number, r: number, axis: 'x' | 'z', t: number) => {
    const s = signals.find(x => x.c === c && x.r === r)!
    const ph = phaseAt(t + s.offset)
    return { state: axis === 'z' ? ph.ns : ph.ew, ph }
  }

  // ---------- street lamps, trees, bins, hydrants ----------
  const streetProp = (x: number, z: number, yaw: number, k: number) => {
    const kind = k % 4
    const o = kind === 0 || kind === 2 ? makeLamp() : kind === 1 ? makeStreetTree(rand) : (rand() < 0.5 ? makeBin() : makeHydrant())
    o.position.set(x, 0.08, z)
    o.rotation.y = yaw
    statics.add(o)
  }
  for (const c of ROADS) {
    for (let j = 0; j < N; j++) {
      if (isRoad(j)) continue
      for (const s of [1, -1]) streetProp(gw(c) + s * 1.42, gw(j), s > 0 ? Math.PI : 0, j + (s > 0 ? 1 : 0))
    }
  }
  for (const r of ROADS) {
    for (let i = 0; i < N; i++) {
      if (isRoad(i)) continue
      for (const s of [1, -1]) streetProp(gw(i), gw(r) + s * 1.42, s > 0 ? Math.PI / 2 : -Math.PI / 2, i + 2 + (s > 0 ? 1 : 0))
    }
  }

  // ---------- lots: projects, gardens, fillers ----------
  const crowd = new Crowd(110)
  scene.add(crowd.group)
  const buildings: (ProjectBuilding & { face: Face, i: number, j: number })[] = []
  const slotOf = new Map(Object.entries(SLOTS).map(([id, s]) => [`${s[0]},${s[1]}`, id]))
  const kids: { i: number, x: number, z: number, phase: number }[] = []
  const seats: { x: number, z: number, yaw: number }[] = []
  const chatSpots: { x: number, z: number }[] = []
  const fountains = new FountainJets()
  scene.add(fountains.mesh)
  const addBench = (x: number, z: number, yaw: number) => {
    const b = makeBench()
    b.position.set(x, 0.06, z)
    b.rotation.y = yaw
    statics.add(b)
    seats.push({ x, z, yaw })
  }

  function addGarden(i: number, j: number, kind: GardenKind) {
    const x = gw(i)
    const z = gw(j)
    pad(x, z, kind === 'plaza' ? plazaM : grassM)
    if (kind === 'plaza') {
      statics.add(cyl(0.7, 0.75, 0.16, mat('a8a29e'), 24, x, 0.14, z))
      statics.add(cyl(0.62, 0.62, 0.02, waterMat('38bdf8'), 24, x, 0.22, z))
      statics.add(cyl(0.08, 0.1, 0.45, mat('a8a29e'), 10, x, 0.34, z))
      statics.add(sphere(0.12, mat('cbd5e1', { rough: 0.3, metal: 0.4 }), x, 0.58, z, 10))
      fountains.add(x, 0.62, z, 0.36, 0.5)
      for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) addBench(x + Math.sin(a) * 1.1, z + Math.cos(a) * 1.1, a + Math.PI)
      chatSpots.push({ x: x - 0.62, z: z + 0.62 })
      for (const [dx, dz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const t = makeTree(rand, 0.8)
        t.position.set(x + dx! * 1.15, 0.06, z + dz! * 1.15)
        statics.add(t)
      }
      const rack = makeBikeRack(rand)
      rack.position.set(x - 0.6, 0.06, z + 1.25)
      statics.add(rack)
    }
    else if (kind === 'playground') {
      statics.add(slab(1.1, 1.1, sandM, x + 0.5, 0.061, z - 0.5))
      statics.add(box(0.3, 0.5, 0.3, mat('3b82f6'), x - 0.6, 0.31, z + 0.5))
      const slide = box(0.22, 0.03, 0.9, mat('facc15'), x - 0.6, 0.31, z + 1.0)
      slide.rotation.x = -0.55
      statics.add(slide)
      statics.add(box(1.0, 0.04, 0.04, mat('ef4444'), x + 0.5, 0.78, z + 0.6))
      statics.add(box(0.04, 0.75, 0.04, mat('ef4444'), x + 0.02, 0.41, z + 0.6))
      statics.add(box(0.04, 0.75, 0.04, mat('ef4444'), x + 0.98, 0.41, z + 0.6))
      statics.add(cyl(0.3, 0.3, 0.05, mat('10b981'), 16, x - 0.5, 0.09, z - 0.6))
      for (let k = 0; k < 3; k++) {
        const idx = crowd.add(rand)
        kids.push({ i: idx, x: x + 0.2 + k * 0.35, z: z - 0.4, phase: k * 2 })
      }
      for (let k = 0; k < 3; k++) {
        const b = makeBush(rand)
        b.position.set(x - 1.2 + k * 0.3, 0.06, z - 1.2)
        statics.add(b)
      }
    }
    else {
      statics.add(slab(0.35, CELL - 0.2, pathM, x, 0.061, z))
      statics.add(cyl(0.54, 0.54, 0.02, mat('8a7a66'), 20, x + 0.8, 0.065, z - 0.6))
      statics.add(cyl(0.5, 0.5, 0.03, waterMat(), 20, x + 0.8, 0.075, z - 0.6))
      for (let k = 0; k < 5; k++) {
        const t = makeTree(rand, 0.75 + rand() * 0.5)
        t.position.set(x + (rand() - 0.5) * 2.4, 0.06, z + (rand() - 0.5) * 2.4)
        if (Math.abs(t.position.x - x) < 0.35) t.position.x += 0.6
        statics.add(t)
      }
      const fb = makeFlowerBed(0.7, 0.4, rand)
      fb.position.set(x - 0.8, 0.06, z + 0.8)
      statics.add(fb)
      addBench(x + 0.35, z + 0.3, -Math.PI / 2)
    }
  }

  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      if (isRoad(i) || isRoad(j)) continue
      const key = `${i},${j}`
      const pid = slotOf.get(key)
      const x = gw(i)
      const z = gw(j)
      if (pid) {
        const proj = cityBuildings.find(p => p.id === pid)!
        const face = SLOTS[pid]![2]
        pad(x, z, lotM)
        const b = buildProjectBuilding(proj, i * 10 + j)
        b.group.position.set(x, 0, z)
        b.group.rotation.y = FACE_YAW[face]
        scene.add(b.group)
        buildings.push({ ...b, face, i, j })
        continue
      }
      if (CENTRAL_PARK.some(([a, c]) => a === i && c === j)) continue
      if (isCorner(i, j)) {
        addGarden(i, j, cornerKinds[key] ?? 'park')
        continue
      }
      if (rand() < 0.16) {
        addGarden(i, j, 'park')
        continue
      }
      pad(x, z, lotM)
      const face = faceOf(i, j) ?? '+z'
      const f = makeFillerBuilding(rand, 1.6 + rand() * 0.5, 1.5 + rand() * 0.4, 1 + rand() * 2.6)
      f.position.set(x + (rand() - 0.5) * 0.3, 0.06, z)
      f.rotation.y = FACE_YAW[face]
      statics.add(f)
      const t = makeTree(rand, 0.7)
      const off = new THREE.Vector3(1.15, 0, 1.05).applyAxisAngle(new THREE.Vector3(0, 1, 0), FACE_YAW[face])
      t.position.set(x + off.x, 0.06, z + off.z)
      statics.add(t)
    }
  }

  // central park
  {
    const cx = (gw(4) + gw(5)) / 2
    const cz = cx
    statics.add(box(CELL * 2 - 0.06, 0.06, CELL * 2 - 0.06, grassM, cx, 0.03, cz, false))
    statics.add(slab(CELL * 2 - 0.2, 0.4, pathM, cx, 0.061, cz))
    statics.add(slab(0.4, CELL * 2 - 0.2, decalMat('d6c7a1', 2), cx, 0.061, cz))
    statics.add(cyl(0.9, 0.95, 0.18, mat('a8a29e'), 28, cx, 0.15, cz))
    statics.add(cyl(0.8, 0.8, 0.02, waterMat('38bdf8'), 28, cx, 0.25, cz))
    statics.add(cyl(0.1, 0.12, 0.5, mat('a8a29e'), 12, cx, 0.4, cz))
    fountains.add(cx, 0.66, cz, 0.5, 0.68)
    statics.add(cyl(1.05, 1.05, 0.02, mat('8a7a66'), 28, cx + 1.7, 0.065, cz + 1.7))
    const pond = cyl(1.0, 1.0, 0.03, waterMat(), 28, cx + 1.7, 0.075, cz + 1.7)
    pond.castShadow = false
    statics.add(pond)
    for (let k = 0; k < 16; k++) {
      const t = makeTree(rand, 0.8 + rand() * 0.6)
      let px = cx + (rand() - 0.5) * 5.4
      let pz = cz + (rand() - 0.5) * 5.4
      if (Math.abs(px - cx) < 0.5) px += 0.9 * Math.sign(px - cx || 1)
      if (Math.abs(pz - cz) < 0.5) pz += 0.9 * Math.sign(pz - cz || 1)
      if (Math.hypot(px - cx - 1.7, pz - cz - 1.7) < 1.2 || Math.hypot(px - cx, pz - cz) < 1.2) continue
      t.position.set(px, 0.06, pz)
      statics.add(t)
    }
    for (const [dx, dz, a] of [[1.4, 0.35, Math.PI], [-1.4, -0.35, 0], [0.35, -1.4, -Math.PI / 2], [-0.35, 1.4, Math.PI / 2]] as const) addBench(cx + dx, cz + dz, a)
    chatSpots.push({ x: cx - 1.55, z: cz + 1.6 }, { x: cx + 1.2, z: cz - 1.6 })
    for (let k = 0; k < 4; k++) {
      const fb = makeFlowerBed(0.6, 0.35, rand)
      fb.position.set(cx + (k % 2 ? 1 : -1) * 0.9, 0.06, cz + (k < 2 ? 1 : -1) * 0.75)
      statics.add(fb)
    }
  }

  // bus stops in the front yards facing avenue z=7
  const stopZ = gw(7) - 1.5 - 0.05
  const stops = STOPS.map((s, k) => {
    const st = makeBusStop(k === 0 ? 'L4 · L11' : 'L1 · L4 · L11', k === 0 ? '22d3ee' : '0ea5e9')
    st.group.position.set(s.x, 0.06, stopZ)
    scene.add(st.group)
    return { ...s, stop: st }
  })

  scene.add(bakeStatic(statics))
  scene.add(statics)

  // people resting on benches and friends chatting in the squares
  const sitters = seats.filter(() => rand() < 0.62).map(seat => ({ ...seat, i: crowd.add(rand), phase: rand() * 6 }))
  const chatters = chatSpots.flatMap(c => [0, 1, 2].map((k) => {
    const a = (k / 3) * Math.PI * 2 + rand()
    const x = c.x + Math.cos(a) * 0.15
    const z = c.z + Math.sin(a) * 0.15
    return { i: crowd.add(rand), x, z, yaw: Math.atan2(c.x - x, c.z - z), phase: rand() * 6 }
  }))

  // ---------- vehicles ----------
  interface Car {
    g: THREE.Group
    len: number
    axis: 'x' | 'z'
    dir: 1 | -1
    lane: number
    s: number
    v: number
    vmax: number
    kind: VehicleType
    plan: 'straight' | 'left' | 'right' | null
    planKey: string
    turn: null | { C: THREE.Vector3, f: THREE.Vector3, f2: THREE.Vector3, r: number, u: number, next: { axis: 'x' | 'z', dir: 1 | -1, lane: number } }
    dwell: number
    stopDone: Set<number>
    braking: boolean
    side: -1 | 0 | 1
    accel: number
  }
  const cars: Car[] = []
  const laneOf = (axis: 'x' | 'z', dir: 1 | -1, road: number) => (axis === 'z' ? gw(road) - dir * 0.5 : gw(road) + dir * 0.5)
  const fwd = (c: { axis: 'x' | 'z', dir: 1 | -1 }, out = new THREE.Vector3()) => (c.axis === 'x' ? out.set(c.dir, 0, 0) : out.set(0, 0, c.dir))
  const yawOf = (f: THREE.Vector3) => Math.atan2(-f.z, f.x)
  const PALETTE = ['ef4444', '2563eb', 'f59e0b', '10b981', 'f97316', 'e5e7eb', '1f2937', '7c3aed', '0891b2', 'be123c']

  function addCar(kind: VehicleType, axis: 'x' | 'z', dir: 1 | -1, road: number, s: number) {
    const col = kind === 'taxi' ? 'facc15' : kind === 'police' ? 'f8fafc' : kind === 'bus' ? 'dc2626' : PALETTE[Math.floor(rand() * PALETTE.length)]!
    const g = makeVehicle(kind, col)
    scene.add(g)
    const car: Car = {
      g, len: g.userData.len, axis, dir, lane: laneOf(axis, dir, road), s, v: 0, vmax: kind === 'bus' ? 0.95 : 1.15 + rand() * 0.45,
      kind, plan: null, planKey: '', turn: null, dwell: 0, stopDone: new Set(), braking: false, side: 0, accel: 0,
    }
    cars.push(car)
    return car
  }
  const spawnS = [-12.8, -4.2, 3.6, 11.9]
  let k = 0
  for (const road of ROADS) {
    for (const axis of ['x', 'z'] as const) {
      for (const dir of [1, -1] as const) {
        for (let n = 0; n < 2; n++) {
          const s = spawnS[(k + n * 2) % spawnS.length]! + (rand() - 0.5) * 0.8
          const kind: VehicleType = k === 3 && n === 0 ? 'police' : k % 5 === 1 && n === 1 ? 'taxi' : k % 4 === 2 && n === 0 ? 'van' : rand() < 0.3 ? 'hatch' : 'sedan'
          addCar(kind, axis, dir, road, s)
        }
        k++
      }
    }
  }
  const buses = [addCar('bus', 'x', -1, 7, 5.6), addCar('bus', 'x', 1, 2, -2.0), addCar('bus', 'z', 1, 7, 0.5)]

  const tmpV = new THREE.Vector3()
  const tmpF = new THREE.Vector3()
  const tmpR = new THREE.Vector3()
  const carPos = (c: Car, out: THREE.Vector3) => (c.axis === 'x' ? out.set(c.s, 0, c.lane) : out.set(c.lane, 0, c.s))
  const stopLane = laneOf('x', -1, 7)

  function updateCars(env: CityEnv) {
    let alexaBus = false
    for (const c of cars) {
      const isBus = c.kind === 'bus'
      if (c.kind === 'police') {
        c.g.userData.siren = !!env.alarmId
        c.vmax = env.alarmId ? 2.1 : 1.3
      }
      let vTarget = c.vmax
      c.braking = false
      const pos = c.g.position

      if (!c.turn) {
        const crosses = ROADS.map(gw)
        let next: number | null = null
        for (const cc of crosses) {
          const d = (cc - c.s) * c.dir
          if (d > -0.9 && (next === null || d < (next - c.s) * c.dir)) next = cc
        }
        if (next !== null) {
          const d = (next - c.s) * c.dir
          const roadIdx = ROADS[crosses.indexOf(next)]!
          const myRoad = ROADS.find(r => Math.abs(laneOf(c.axis, c.dir, r) - c.lane) < 0.01)!
          const key = c.axis === 'z' ? `${myRoad},${roadIdx}` : `${roadIdx},${myRoad}`
          if (d < 4 && c.planKey !== key) {
            c.planKey = key
            const r = rand()
            c.plan = isBus ? 'right' : r < 0.55 ? 'straight' : r < 0.8 ? 'right' : 'left'
            c.side = c.plan === 'right' ? 1 : c.plan === 'left' ? -1 : 0
          }
          const [ic, ir] = key.split(',').map(Number) as [number, number]
          const { state } = lightFor(ic, ir, c.axis, env.t)
          const front = c.s + c.dir * c.len / 2
          const toStop = (next - c.dir * 1.62 - front) * c.dir
          if (state !== 'green' && toStop > -0.05 && (state === 'red' || toStop > 0.5)) {
            vTarget = Math.min(vTarget, Math.max(0, toStop - 0.04) * 1.6)
            c.braking = true
          }
          if (c.plan && c.plan !== 'straight' && c.planKey === key) {
            const right = c.plan === 'right'
            const f = fwd(c, new THREE.Vector3())
            // right-hand vector = forward × up: (0,0,d) → (−d,0,0); (d,0,0) → (0,0,d)
            const rv = c.axis === 'z' ? new THREE.Vector3(-c.dir, 0, 0) : new THREE.Vector3(0, 0, c.dir)
            const f2 = right ? rv : rv.clone().multiplyScalar(-1)
            const nAxis: 'x' | 'z' = c.axis === 'z' ? 'x' : 'z'
            const nDir = (nAxis === 'x' ? f2.x : f2.z) as 1 | -1
            const nLane = laneOf(nAxis, nDir, roadIdx)
            const r = right ? 0.5 : 1.0
            const startS = nLane - c.dir * r
            if ((startS - c.s) * c.dir <= 0) {
              const P0 = carPos(c, new THREE.Vector3())
              c.turn = { C: P0.clone().addScaledVector(f2, r), f, f2, r, u: 0, next: { axis: nAxis, dir: nDir, lane: nLane } }
              c.plan = null
            }
          }
        }
        // bus stops: dwell at the Alexa stop and at the station
        if (isBus && c.axis === 'x' && c.dir === -1 && Math.abs(c.lane - stopLane) < 0.01) {
          stops.forEach((st, si) => {
            const to = c.s - (st.x + BUS_DOOR)
            if (to > 0 && to < 1.3 && !c.stopDone.has(si)) vTarget = Math.min(vTarget, to * 1.4 + 0.02)
            if (to <= 0.03 && to > -0.25 && !c.stopDone.has(si)) {
              c.stopDone.add(si)
              c.dwell = 3.6
              onBusArrive(si, c, env)
            }
            if (st.id === 'bus-salamanca-alexa' && to > -0.3 && to < 0.8) alexaBus = true
          })
          if (c.s < STOPS[STOPS.length - 1]!.x - 4) c.stopDone.clear()
        }
        if (c.dwell > 0) {
          c.dwell -= env.dt
          vTarget = 0
        }
      }

      // following + yield to police sirens
      carPos(c, tmpV)
      if (c.turn) tmpV.copy(pos)
      const f = c.turn ? tmpF.set(Math.cos(c.g.rotation.y), 0, -Math.sin(c.g.rotation.y)) : fwd(c, tmpF)
      tmpR.set(-f.z, 0, f.x)
      for (const o of cars) {
        if (o === c) continue
        const rx = o.g.position.x - tmpV.x
        const rz = o.g.position.z - tmpV.z
        const ahead = rx * f.x + rz * f.z
        if (ahead <= 0 || ahead > 3) continue
        if (Math.abs(rx * tmpR.x + rz * tmpR.z) > 0.34) continue
        const gap = ahead - (c.len + o.len) / 2
        vTarget = Math.min(vTarget, Math.max(0, gap - 0.22) * 1.3)
        if (gap < 0.6) c.braking = true
      }
      if (env.siren && tmpV.distanceTo(env.siren) < 2.4) {
        vTarget *= 0.2
        c.braking = true
      }

      const acc = vTarget > c.v ? 1.1 : 3.5
      const vPrev = c.v
      c.v += THREE.MathUtils.clamp(vTarget - c.v, -acc * env.dt, acc * env.dt)
      if (c.v < 0.001) c.v = 0
      c.accel += ((c.v - vPrev) / Math.max(env.dt, 1e-3) - c.accel) * Math.min(1, env.dt * 8)

      if (c.turn) {
        const T = c.turn
        T.u += (c.v * env.dt) / (T.r * Math.PI / 2)
        const u = Math.min(1, T.u)
        const th = u * Math.PI / 2
        pos.copy(T.C).addScaledVector(T.f2, -T.r * Math.cos(th)).addScaledVector(T.f, T.r * Math.sin(th))
        const dir = tmpF.copy(T.f2).multiplyScalar(Math.sin(th)).addScaledVector(T.f, Math.cos(th))
        c.g.rotation.y = yawOf(dir)
        if (u >= 1) {
          c.axis = T.next.axis
          c.dir = T.next.dir
          c.lane = T.next.lane
          c.s = c.axis === 'x' ? pos.x : pos.z
          c.turn = null
          c.side = 0
        }
      }
      else {
        c.s += c.dir * c.v * env.dt
        if (c.s * c.dir > EDGE + 1) c.s = -c.dir * (EDGE + 1)
        carPos(c, pos)
        c.g.rotation.y = yawOf(fwd(c, tmpF))
      }
      animateVehicle(c.g, env, c.v, c.braking || c.v < 0.05, { accel: c.accel, turn: c.turn ? c.side : 0, blink: c.side })
    }
    return alexaBus
  }

  // ---------- passengers at the stops ----------
  interface Passenger { i: number, stop: number, state: 'wait' | 'board' | 'gone', x: number, z: number, tx: number, tz: number, wait: number, phase: number }
  const passengers: Passenger[] = []
  stops.forEach((st, si) => {
    for (let q = 0; q < 2; q++) {
      const i = crowd.add(rand)
      passengers.push({ i, stop: si, state: 'wait', x: st.x - 0.3 + q * 0.4, z: stopZ + 0.02, tx: 0, tz: 0, wait: 0, phase: rand() * 6 })
    }
  })
  const alighters = Array.from({ length: 3 }, () => ({ i: crowd.add(rand), active: false, x: 0, z: 0, t: 0, phase: rand() * 6 }))
  function onBusArrive(si: number, bus: Car, env: CityEnv) {
    const doorX = bus.s - BUS_DOOR
    const waiting = passengers.find(p => p.stop === si && p.state === 'wait')
    if (waiting) {
      waiting.state = 'board'
      waiting.tx = doorX
      waiting.tz = gw(7) - 0.72
    }
    const a = alighters.find(x => !x.active)
    if (a) {
      a.active = true
      a.x = doorX
      a.z = gw(7) - 0.72
      a.t = 0
    }
    if (STOPS[si]!.id === 'bus-salamanca-alexa') {
      if (env.selectedId === 'bus-salamanca-alexa' || env.selectedId === 'bus-salamanca-web') env.sfx.chime()
    }
    else if (env.selectedId === 'bus-salamanca-web') env.sfx.horn()
  }
  function updatePassengers(env: CityEnv) {
    for (const p of passengers) {
      if (p.state === 'wait') crowd.set(p.i, p.x, 0.08, p.z, 0, 0)
      else if (p.state === 'board') {
        const dx = p.tx - p.x
        const dz = p.tz - p.z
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
          p.x = STOPS[p.stop]!.x - 0.3 + rand() * 0.6
          p.z = stopZ + 0.02
        }
      }
    }
    for (const a of alighters) {
      if (!a.active) {
        crowd.hide(a.i)
        continue
      }
      a.t += env.dt
      // step off the bus onto the pavement, then walk away along it
      if (a.t < 1.2) a.z = THREE.MathUtils.lerp(gw(7) - 0.72, gw(7) - SW, a.t / 1.2)
      else a.x -= 0.4 * env.dt
      crowd.walk(a.i, a.x, 0.08, a.z, a.t < 1.2 ? Math.PI : -Math.PI / 2, env.t, a.phase, 0.4)
      if (a.t > 7) a.active = false
    }
  }

  // ---------- pedestrians: sidewalk graph ----------
  interface PNode { x: number, z: number, edges: { to: PNode, cross: null | { c: number, r: number, along: 'x' | 'z' } }[] }
  const nodes = new Map<string, PNode>()
  const node = (x: number, z: number) => {
    const key = `${x.toFixed(2)},${z.toFixed(2)}`
    let n = nodes.get(key)
    if (!n) {
      n = { x, z, edges: [] }
      nodes.set(key, n)
    }
    return n
  }
  const link = (a: PNode, b: PNode, cross: PNode['edges'][number]['cross']) => {
    a.edges.push({ to: b, cross })
    b.edges.push({ to: a, cross })
  }
  for (const c of ROADS) {
    for (const s of [1, -1]) {
      const x = gw(c) + s * SW
      const pts: { z: number, cross?: number }[] = [{ z: -EDGE }]
      for (const r of ROADS) pts.push({ z: gw(r) - SW }, { z: gw(r) + SW, cross: r })
      pts.push({ z: EDGE })
      for (let q = 1; q < pts.length; q++) link(node(x, pts[q - 1]!.z), node(x, pts[q]!.z), pts[q]!.cross !== undefined ? { c, r: pts[q]!.cross!, along: 'z' } : null)
    }
  }
  for (const r of ROADS) {
    for (const s of [1, -1]) {
      const z = gw(r) + s * SW
      const pts: { x: number, cross?: number }[] = [{ x: -EDGE }]
      for (const c of ROADS) pts.push({ x: gw(c) - SW }, { x: gw(c) + SW, cross: c })
      pts.push({ x: EDGE })
      for (let q = 1; q < pts.length; q++) link(node(pts[q - 1]!.x, z), node(pts[q]!.x, z), pts[q]!.cross !== undefined ? { c: pts[q]!.cross!, r, along: 'x' } : null)
    }
  }
  const nodeList = [...nodes.values()]
  interface Ped { i: number, from: PNode, to: PNode, cross: PNode['edges'][number]['cross'], u: number, len: number, speed: number, phase: number, ox: number, oz: number }
  const peds: Ped[] = []
  for (let q = 0; q < 56; q++) {
    const a = nodeList[Math.floor(rand() * nodeList.length)]!
    const e = a.edges[Math.floor(rand() * a.edges.length)]!
    if (e.cross) continue
    peds.push({ i: crowd.add(rand), from: a, to: e.to, cross: null, u: rand(), len: Math.hypot(e.to.x - a.x, e.to.z - a.z), speed: 0.28 + rand() * 0.18, phase: rand() * 6, ox: (rand() - 0.5) * 0.16, oz: (rand() - 0.5) * 0.16 })
  }
  function choose(p: Ped) {
    const here = p.to
    const opts = here.edges.filter(e => e.to !== p.from || here.edges.length === 1)
    const e = opts[Math.floor(rand() * opts.length)] ?? here.edges[0]!
    p.from = here
    p.to = e.to
    p.cross = e.cross
    p.u = 0
    p.len = Math.hypot(e.to.x - here.x, e.to.z - here.z)
  }
  function updatePeds(env: CityEnv) {
    for (const p of peds) {
      let moving = true
      if (p.cross && p.u === 0) {
        const { ph } = lightFor(p.cross.c, p.cross.r, p.cross.along === 'z' ? 'z' : 'x', env.t)
        const walk = p.cross.along === 'z' ? ph.ns === 'green' : ph.ew === 'green'
        if (!walk || ph.elapsed > 4) moving = false
      }
      if (moving) {
        p.u += (p.speed * env.dt) / p.len
        if (p.u >= 1) choose(p)
      }
      const x = p.from.x + (p.to.x - p.from.x) * p.u + (p.cross ? 0 : p.ox)
      const z = p.from.z + (p.to.z - p.from.z) * p.u + (p.cross ? 0 : p.oz)
      crowd.walk(p.i, x, 0.08, z, Math.atan2(p.to.x - p.from.x, p.to.z - p.from.z), env.t, p.phase, moving ? p.speed : 0)
    }
    for (const st of sitters) crowd.sit(st.i, st.x, 0.1725, st.z, st.yaw, env.t, st.phase)
    for (const ch of chatters) crowd.chat(ch.i, ch.x, 0.08, ch.z, ch.yaw, env.t, ch.phase)
    for (const kid of kids) {
      const bounce = Math.abs(Math.sin(env.t * 3 + kid.phase)) * 0.12
      crowd.set(kid.i, kid.x, 0.08 + bounce, kid.z, env.t * 0.8 + kid.phase, Math.sin(env.t * 8 + kid.phase) * 0.5, 0.7)
    }
  }

  // ---------- sky: clouds, providers, links, birds ----------
  // decorative clouds on the far horizon (never between the camera and the city)
  const cloudLayer = new CloudLayer(10, { x0: -45, x1: 45, z0: -44, z1: -20, y0: 9, y1: 15 })
  scene.add(cloudLayer.group)
  const providerPos: Record<string, [number, number, number]> = {
    'cloud-oracle': [-15, 9.5, -15], 'cloud-vercel': [4, 11, -19], 'cloud-github': [-19, 10.5, 2], 'cloud-aws': [15, 10, -16],
  }
  const providers: ProviderCloud[] = cloudDefs.map((c, n) => {
    const pc = makeProviderCloud(c, c.subtitle[props.loc] ?? c.subtitle.en, n + 5)
    pc.group.position.set(...(providerPos[c.id] ?? [0, 11, 0]))
    scene.add(pc.group)
    return pc
  })
  const links = new LinkBeams()
  scene.add(links.mesh)
  const birds = new Birds(10, new THREE.Vector3(0, 0, 0), 12)
  scene.add(birds.group)

  // ---------- security + police ----------
  const nearestEdgeRoute = (b: typeof buildings[number]) => {
    const entrance = b.group.localToWorld(b.entrance.clone())
    const f = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), FACE_YAW[b.face])
    const road = Math.abs(f.x) > 0.5 ? b.i + Math.round(f.x) : b.j + Math.round(f.z)
    let front: THREE.Vector3
    let spawn: THREE.Vector3
    if (Math.abs(f.x) > 0.5) {
      const x = gw(road) - Math.sign(f.x) * SW
      front = new THREE.Vector3(x, 0.08, entrance.z)
      spawn = new THREE.Vector3(x, 0.08, entrance.z > 0 ? EDGE : -EDGE)
    }
    else {
      const z = gw(road) - Math.sign(f.z) * SW
      front = new THREE.Vector3(entrance.x, 0.08, z)
      spawn = new THREE.Vector3(entrance.x > 0 ? EDGE : -EDGE, 0.08, z)
    }
    entrance.y = 0.08
    return [spawn, front, entrance]
  }
  const planPolice: PolicePlanner = (R) => {
    let best: { vertical: boolean, center: number, dist: number } | null = null
    for (const c of ROADS) {
      const d = Math.abs(R.x - gw(c))
      if (!best || d < best.dist) best = { vertical: true, center: gw(c), dist: d }
    }
    for (const r of ROADS) {
      const d = Math.abs(R.z - gw(r))
      if (!best || d < best.dist) best = { vertical: false, center: gw(r), dist: d }
    }
    if (!best || best.dist > 5) return null
    const road = best
    const lat = road.vertical ? R.x : R.z
    const along = THREE.MathUtils.clamp(road.vertical ? R.z : R.x, -EDGE + 1.5, EDGE - 1.5)
    const side = Math.sign(lat - road.center) || 1
    const startAlong = along > 0 ? EDGE + 3 : -EDGE - 3
    const dir = Math.sign(along - startAlong)
    const P = (a: number, l: number) => (road.vertical ? new THREE.Vector3(l, 0, a) : new THREE.Vector3(a, 0, l))
    return {
      drive: [P(startAlong, road.center), P(along - dir * 0.9, road.center), P(along, road.center + side * 0.62)],
      exit: [P(along + dir * 1.2, road.center), P(dir * (EDGE + 4), road.center)],
    }
  }
  scene.updateMatrixWorld(true)
  const sites: SecureSite[] = buildings.filter(b => b.project.secure).map(b => ({ id: b.project.id, title: b.project.title, route: nearestEdgeRoute(b) }))
  const security = new Security(scene, sites, e => emit('security', e), planPolice)

  // ---------- environment ----------
  const peers = buildings.map(b => b.group.localToWorld(b.anchor.clone().setY(b.anchor.y - 0.2)))
  const env: CityEnv = { t: 0, dt: 0, night: stage.night(), selectedId: props.selectedId, hoveredId: null, alarmId: null, sfx, peers, fx, siren: null, crowd }

  // ---------- camera & controls ----------
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.minDistance = 8
  controls.maxDistance = 64
  controls.maxPolarAngle = 1.2
  controls.minPolarAngle = 0.25
  controls.screenSpacePanning = false
  controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE }
  controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE }
  // portrait screens need a wider shot to fit the whole map
  const HOME_POS = new THREE.Vector3(25, 27, 29).multiplyScalar(host.clientWidth < host.clientHeight ? 1.5 : 1)
  const HOME_TARGET = new THREE.Vector3(0, 0, 1)
  camera.position.set(62, 72, 72)
  controls.target.copy(HOME_TARGET)

  interface Fly { fromP: THREE.Vector3, toP: THREE.Vector3, fromT: THREE.Vector3, toT: THREE.Vector3, u: number, dur: number }
  let fly: Fly | null = { fromP: camera.position.clone(), toP: HOME_POS.clone(), fromT: HOME_TARGET.clone(), toT: HOME_TARGET.clone(), u: 0, dur: 2.4 }
  let orbiting: THREE.Vector3 | null = null
  let staticView = false
  const viewOff = { x: 0, y: 0 }
  const flyTo = (toP: THREE.Vector3, toT: THREE.Vector3, dur = 1.3) => {
    fly = { fromP: camera.position.clone(), toP, fromT: controls.target.clone(), toT, u: 0, dur }
  }

  const anchorOf = (id: string) => {
    const b = buildings.find(x => x.project.id === id)
    return b ? b.group.localToWorld(b.anchor.clone().setY(b.anchor.y - 0.3)) : null
  }
  function setLinks(id: string | null) {
    const list: { from: THREE.Vector3, to: THREE.Vector3, color: string }[] = []
    const portOf = (infra: string) => (infra === 'homelab' ? anchorOf('homelab') : providers.find(pc => pc.project.id === `cloud-${infra}`)?.port ?? null)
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
    const cloud = providers.find(pc => pc.project.id === id)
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
    setLinks(id)
    const b = buildings.find(x => x.project.id === id)
    const cloud = providers.find(pc => pc.project.id === id)
    if (!b && !cloud) {
      if (orbiting) {
        const off = camera.position.clone().sub(orbiting).setY(0).setLength(17)
        flyTo(orbiting.clone().add(off).setY(18), orbiting.clone().setY(0), 1.1)
      }
      orbiting = null
      controls.enabled = true
      return
    }
    controls.enabled = false
    sfx.whoosh()
    if (cloud) {
      // stand across the city looking toward the cloud: city in front, cloud above it
      const c = cloud.group.position
      const d = c.clone().setY(0).normalize()
      const focus = new THREE.Vector3(c.x * 0.55, 8, c.z * 0.55)
      const camP = focus.clone().addScaledVector(d, -26).add(new THREE.Vector3(0, 14, 0))
      flyTo(camP, focus, 1.6)
      orbiting = focus
      staticView = true
      return
    }
    staticView = false
    const bb = b!
    // frame the whole building, rooftop specialty included
    const top = bb.anchor.y
    const focus = bb.group.localToWorld(new THREE.Vector3(0, top * 0.45, 0))
    const front = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), FACE_YAW[bb.face])
    const side = new THREE.Vector3(front.z, 0, -front.x)
    // steep three-quarter view so the lots across the road never block it
    const camP = focus.clone().addScaledVector(front, 4 + top * 1.05).addScaledVector(side, 2.5 + top * 0.45).add(new THREE.Vector3(0, 4 + top * 0.75, 0))
    flyTo(camP, focus)
    orbiting = focus
  }

  function panTo(x: number, z: number) {
    if (env.selectedId) return
    const off = camera.position.clone().sub(controls.target)
    const t = new THREE.Vector3(THREE.MathUtils.clamp(x, -EDGE, EDGE), 0, THREE.MathUtils.clamp(z, -EDGE, EDGE))
    flyTo(t.clone().add(off), t, 0.9)
  }

  function setViewOffset(dt: number) {
    const { w, h } = stage.size()
    const wide = w >= 640
    const tx = env.selectedId && wide ? 210 : 0
    const ty = env.selectedId && !wide ? h * 0.2 : 0
    viewOff.x += (tx - viewOff.x) * Math.min(1, dt * 4)
    viewOff.y += (ty - viewOff.y) * Math.min(1, dt * 4)
    if (Math.abs(viewOff.x) < 0.5 && Math.abs(viewOff.y) < 0.5 && !tx && !ty) camera.clearViewOffset()
    else camera.setViewOffset(w, h, viewOff.x, viewOff.y, w, h)
  }

  // ---------- picking ----------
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
  let lastMove = 0
  function onMove(ev: PointerEvent) {
    if (ev.pointerType !== 'mouse' || down) return
    const now = performance.now()
    if (now - lastMove < 60) return
    lastMove = now
    const id = idOf(stage.pick(ev, pickTargets)?.object ?? null)
    const pid = id && id !== 'robber' ? id : null
    if (pid !== hoveredId.value) hoveredId.value = pid
    host.style.cursor = id ? 'pointer' : 'grab'
  }
  function onDown(ev: PointerEvent) {
    down = { x: ev.clientX, y: ev.clientY }
    if (!sfx.enabled && props.sound) sfx.enable()
  }
  function onUp(ev: PointerEvent) {
    if (!down) return
    const moved = Math.hypot(ev.clientX - down.x, ev.clientY - down.y)
    down = null
    if (moved > 6) return
    const id = idOf(stage.pick(ev, pickTargets)?.object ?? null)
    if (id === 'robber') {
      security.tryCatch(env)
      return
    }
    if (id) {
      sfx.click()
      emit('select', id)
    }
    else if (env.selectedId) emit('select', null)
  }
  const el = renderer.domElement
  el.addEventListener('pointermove', onMove)
  el.addEventListener('pointerdown', onDown)
  el.addEventListener('pointerup', onUp)
  host.style.cursor = 'grab'

  // ---------- intro: buildings rise one by one ----------
  const riseAt = new Map(buildings.map((b, idx) => [b, 0.4 + idx * 0.08]))
  buildings.forEach(b => b.group.scale.set(1, 0.001, 1))

  // ---------- loop ----------
  const busPinPos = new THREE.Vector3()
  const anchorW = new THREE.Vector3()
  const focusSun = new THREE.Vector3()
  const alexaB = buildings.find(b => b.project.id === 'bus-salamanca-alexa')
  let adTimer = 0
  let mapTimer = 0
  let readySent = false
  const shownPos: { id: string, x: number, y: number, v: boolean }[] = []
  const pinShift = new Map<string, number>()
  const ray = new THREE.Raycaster()
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  const hitP = new THREE.Vector3()
  const ndc = new THREE.Vector2()

  stage.start((dt, t) => {
    env.t = t
    env.dt = dt
    env.night = stage.night()
    env.hoveredId = hoveredId.value

    for (const b of buildings) {
      const start = riseAt.get(b)!
      if (t < start + 1.2) {
        const u = THREE.MathUtils.clamp((t - start) / 1.1, 0, 1)
        b.group.scale.y = Math.max(0.001, 1 - Math.pow(1 - u, 3) + Math.sin(u * Math.PI) * 0.06)
      }
      else if (b.group.scale.y !== 1) b.group.scale.y = 1
      b.update(env)
    }
    updateFillers(env)
    updateLamps(env)
    updateBuildingsShared(env)
    updateVehicleShared(env)
    updateWater(t)
    fountains.update(env)
    for (const s of stops) s.stop.update(env)
    for (const s of signals) {
      const ph = phaseAt(t + s.offset)
      setSignal(s.ns, ph.ns)
      setSignal(s.ew, ph.ew)
    }
    const alexaBus = updateCars(env)
    if (alexaBus !== speaking.value) speaking.value = alexaBus
    if (alexaB) alexaB.state.speaking = alexaBus
    updatePeds(env)
    updatePassengers(env)
    crowd.commit()
    security.update(env)
    cloudLayer.update(env)
    for (const p of providers) p.update(env)
    links.update(env)
    birds.update(env)

    // camera
    if (fly) {
      fly.u = Math.min(1, fly.u + dt / fly.dur)
      const e = easeInOut(fly.u)
      camera.position.lerpVectors(fly.fromP, fly.toP, e)
      controls.target.lerpVectors(fly.fromT, fly.toT, e)
      camera.lookAt(controls.target)
      if (fly.u >= 1) fly = null
    }
    else if (orbiting) {
      const off = camera.position.clone().sub(orbiting)
      off.applyAxisAngle(new THREE.Vector3(0, 1, 0), staticView ? 0 : dt * 0.13)
      camera.position.copy(orbiting).add(off)
      camera.lookAt(orbiting)
      controls.target.copy(orbiting)
    }
    else {
      controls.update()
      controls.target.x = THREE.MathUtils.clamp(controls.target.x, -EDGE, EDGE)
      controls.target.z = THREE.MathUtils.clamp(controls.target.z, -EDGE, EDGE)
    }
    setViewOffset(dt)
    stage.aimSun(focusSun.copy(controls.target).setY(0))

    // pins (with a small declutter pass so bubbles never stack)
    adTimer += dt
    if (adTimer > 4.5) {
      adTimer = 0
      adIndex.value++
    }
    const pinsApi = pinsRef.value
    if (pinsApi) {
      shownPos.length = 0
      const shownIds = new Set(shown.value)
      for (const b of buildings) {
        b.group.localToWorld(anchorW.copy(b.anchor))
        const p = stage.project(anchorW)
        if (shownIds.has(b.project.id)) shownPos.push({ id: b.project.id, x: p.x, y: p.y, v: p.visible })
        else pinsApi.place(b.project.id, p.x, p.y, p.visible)
      }
      shownPos.sort((a, b) => a.y - b.y)
      const baseY = shownPos.map(p => p.y)
      for (let a = 0; a < shownPos.length; a++) {
        for (let b = 0; b < a; b++) {
          const A = shownPos[a]!
          const B = shownPos[b]!
          if (Math.abs(A.x - B.x) < 210 && Math.abs(A.y - B.y) < 52) A.y = B.y + 52
        }
      }
      shownPos.forEach((sp, k) => {
        const want = sp.y - baseY[k]!
        const cur = pinShift.get(sp.id) ?? 0
        const next = cur + (want - cur) * Math.min(1, dt * 9)
        pinShift.set(sp.id, next)
        pinsApi.place(sp.id, sp.x, baseY[k]! + next, sp.v)
      })
      buses.forEach((bus, i) => {
        busPinPos.copy(bus.g.position).setY(0.75)
        const p = stage.project(busPinPos)
        pinsApi.place(`bus-${i}`, p.x, p.y, p.visible && busPinsOn.value)
      })
      if (alexaB) {
        alexaB.group.localToWorld(anchorW.copy(alexaB.anchor).setY(alexaB.anchor.y + 0.9))
        const p = stage.project(anchorW)
        pinsApi.place('speech-alexa', p.x, p.y, p.visible && speaking.value)
      }
    }

    // minimap feed (~10 Hz)
    mapTimer += dt
    if (mapTimer > 0.1 && mapRef.value) {
      mapTimer = 0
      const view: [number, number][] = []
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        ndc.set(x, y)
        ray.setFromCamera(ndc, camera)
        const hit = ray.ray.intersectPlane(ground, hitP) ?? ray.ray.at(60, hitP)
        view.push([THREE.MathUtils.clamp(hit.x, -40, 40), THREE.MathUtils.clamp(hit.z, -40, 40)])
      }
      const rp = security.visible ? security.position(new THREE.Vector3()) : null
      const pp = security.policePosition(new THREE.Vector3())
      mapRef.value.update({
        buses: buses.map(b => [b.g.position.x, b.g.position.z]),
        robber: rp ? [rp.x, rp.z] : null,
        police: pp ? [pp.x, pp.z] : null,
        view,
      })
    }

    if (!readySent && t > 0.2) {
      readySent = true
      emit('ready')
    }
  })

  api = {
    select,
    setTod: m => stage.setTod(m),
    sound: (on) => {
      if (on) sfx.enable()
      else sfx.disable()
    },
    panTo,
  }
  if (props.selectedId) select(props.selectedId)

  if (import.meta.dev) {
    (window as unknown as { __city: unknown }).__city = {
      info: renderer.info,
      robber: () => (security.visible ? stage.project(security.position(new THREE.Vector3()).setY(0.25)) : null),
      police: () => security.policePosition(new THREE.Vector3()),
      stats: () => {
        const by: Record<string, number> = {}
        scene.traverse((o) => {
          const m = o as THREE.Mesh
          if (!m.isMesh || !m.visible) return
          let k = 'other'
          let q: THREE.Object3D | null = o
          while (q) {
            if (q.userData.projectId) {
              k = 'b:' + q.userData.projectId
              break
            }
            q = q.parent
          }
          if (k === 'other' && (m.parent?.userData.len || m.parent?.parent?.userData.len)) k = 'vehicle'
          const n = Array.isArray(m.material) ? m.material.length : 1
          by[k] = (by[k] ?? 0) + n
        })
        return by
      },
    }
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && env.selectedId) emit('select', null)
  }
  window.addEventListener('keydown', onKey)

  onBeforeUnmount(() => {
    window.removeEventListener('keydown', onKey)
    el.removeEventListener('pointermove', onMove)
    el.removeEventListener('pointerdown', onDown)
    el.removeEventListener('pointerup', onUp)
    controls.dispose()
    sfx.dispose()
    stage.dispose()
    clearKitCaches()
    clearBuildingCaches()
    api = null
  })
})

function onPinSelect(id: string) {
  emit('select', id)
}
function onPinHover(id: string | null) {
  hoveredId.value = id
}
function onMapPick(p: { id?: string, x: number, z: number }) {
  if (p.id) emit('select', p.id)
  else api?.panTo(p.x, p.z)
}
</script>

<template>
  <div class="relative h-full w-full">
    <div ref="hostRef" class="absolute inset-0" />
    <CityPins
      ref="pinsRef"
      :pins="pins"
      :shown="shown"
      :selected-id="selectedId"
      @select="onPinSelect"
      @hover="onPinHover"
    />
    <CityMinimap
      ref="mapRef"
      class="absolute bottom-36 left-4 hidden lg:block"
      :layout="mapLayout"
      :selected-id="selectedId"
      :loc="loc"
      @pick="onMapPick"
    />
  </div>
</template>

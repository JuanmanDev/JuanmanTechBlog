/**
 * Renderer + scene + lighting rig shared by both city views.
 *
 * Quality & stability choices
 * - One render path per device: desktop always renders through an MSAA
 *   composer (bloom just ramps its strength), phones always render directly.
 *   Nothing switches at dusk, so the image never "blinks".
 * - Shadows are snapped to the shadow-map texel grid, so they stay rock steady
 *   while the camera pans (no crawling edges).
 * - The sky dome doubles as image-based lighting: it is baked into a PMREM
 *   environment, so glass, cars and water reflect the actual sky.
 * - The sun follows a path: low and warm at dawn/sunset (long shadows),
 *   high at noon; a cool moon at night.
 * - Shaders are compiled up-front while the loader is showing.
 */
import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { setMaxAnisotropy, tickFx } from './shaderFx'

export type TodMode = 'auto' | 'dawn' | 'day' | 'sunset' | 'night'

interface TodPalette {
  sun: number
  sunI: number
  hemiSky: number
  hemiGround: number
  hemiI: number
  top: number
  horizon: number
  fog: number
  night: number
  glow: number
  envI: number
  /** sun elevation / azimuth in radians */
  elev: number
  azim: number
  exposure: number
}

type Palettes = Record<Exclude<TodMode, 'auto'>, TodPalette>

const PALETTES: Palettes = {
  dawn: { sun: 0xffb98a, sunI: 2.5, hemiSky: 0xd9c6e6, hemiGround: 0x6b5a54, hemiI: 0.32, top: 0x6f96d4, horizon: 0xf6c9a6, fog: 0xecd3c2, night: 0.3, glow: 0xffb27a, envI: 0.5, elev: 0.36, azim: 0.35, exposure: 1.0 },
  day: { sun: 0xfff6e8, sunI: 3.1, hemiSky: 0xdcebff, hemiGround: 0x6f7a63, hemiI: 0.34, top: 0x4a8fe0, horizon: 0xcfe4f6, fog: 0xd2e4f4, night: 0, glow: 0xfff6d8, envI: 0.55, elev: 0.98, azim: 0.9, exposure: 1.0 },
  sunset: { sun: 0xff8e4f, sunI: 2.4, hemiSky: 0x9c86c4, hemiGround: 0x5a4450, hemiI: 0.3, top: 0x39488d, horizon: 0xf59a64, fog: 0xc88a80, night: 0.62, glow: 0xff7a3d, envI: 0.45, elev: 0.26, azim: 2.55, exposure: 1.0 },
  night: { sun: 0x9fb8f0, sunI: 0.55, hemiSky: 0x33427a, hemiGround: 0x141a2a, hemiI: 0.5, top: 0x030817, horizon: 0x1a2446, fog: 0x121a36, night: 1, glow: 0xdbe7ff, envI: 0.32, elev: 0.85, azim: 1.7, exposure: 1.05 },
}

/**
 * "Calm" grade (street view): lower exposure and fill light, a hazier,
 * slightly warm sky and a lower sun for longer, modelling shadows — so pastel
 * walls and white trims stop clipping and the focused building can be lit as
 * the hero. Night keeps a deep blue sky and a dimmer moon.
 */
const CALM: Palettes = {
  dawn: { sun: 0xffbf94, sunI: 2.1, hemiSky: 0xc9bcd9, hemiGround: 0x4f4642, hemiI: 0.24, top: 0x5f7fb6, horizon: 0xe2bfa3, fog: 0xd6c0b2, night: 0.32, glow: 0xffb27a, envI: 0.3, elev: 0.34, azim: 0.55, exposure: 0.86 },
  day: { sun: 0xffe6c8, sunI: 2.5, hemiSky: 0xbfd2ea, hemiGround: 0x545b4d, hemiI: 0.26, top: 0x4a72b0, horizon: 0xb4c8de, fog: 0xadc2d8, night: 0, glow: 0xffefd6, envI: 0.3, elev: 0.56, azim: 0.62, exposure: 0.84 },
  sunset: { sun: 0xff9a5c, sunI: 2.0, hemiSky: 0x8a7bb3, hemiGround: 0x3f3340, hemiI: 0.24, top: 0x313d78, horizon: 0xd98a63, fog: 0xa77a78, night: 0.62, glow: 0xff7a3d, envI: 0.28, elev: 0.26, azim: 2.4, exposure: 0.88 },
  night: { sun: 0x8fa6d8, sunI: 0.42, hemiSky: 0x2a3766, hemiGround: 0x0f1422, hemiI: 0.4, top: 0x040a1a, horizon: 0x141d3a, fog: 0x10172e, night: 1, glow: 0xc7d6f5, envI: 0.22, elev: 0.85, azim: 1.7, exposure: 0.96 },
}

export type StageMood = 'default' | 'calm'

export function resolveTod(mode: TodMode, now = new Date()): Exclude<TodMode, 'auto'> {
  if (mode !== 'auto') return mode
  const h = now.getHours() + now.getMinutes() / 60
  if (h >= 6.5 && h < 9) return 'dawn'
  if (h >= 9 && h < 18.5) return 'day'
  if (h >= 18.5 && h < 21) return 'sunset'
  return 'night'
}

export interface Stage {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  sun: THREE.DirectionalLight
  night: () => number
  setTod: (mode: TodMode) => void
  /** 0..1 — darken sky, fog and exposure a little (e.g. for the site's dark theme) */
  setDim: (v: number) => void
  /** keep the shadow frustum centred on `focus` (texel-snapped: no crawling) */
  aimSun: (focus: THREE.Vector3) => void
  pick: (ev: { clientX: number, clientY: number }, targets: THREE.Object3D[]) => THREE.Intersection | null
  /** world → CSS px inside the host; `visible` false when behind camera */
  project: (v: THREE.Vector3) => { x: number, y: number, visible: boolean }
  size: () => { w: number, h: number }
  start: (frame: (dt: number, t: number) => void) => void
  dispose: () => void
}

const SKY_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position.z = gl_Position.w; // always at the far plane
}`

const SKY_FRAG = /* glsl */`
uniform vec3 top;
uniform vec3 horizon;
uniform vec3 glow;
uniform vec3 ground;
uniform vec3 sunDir;
uniform float night;
varying vec3 vDir;
void main() {
  vec3 d = normalize(vDir);
  float h = clamp(d.y, -1.0, 1.0);
  vec3 col = mix(horizon, top, pow(max(h, 0.0), 0.5));
  // below the horizon: fade to the ground tint (matters for reflections)
  col = mix(col, ground, smoothstep(0.0, -0.25, h));
  float s = max(dot(d, normalize(sunDir)), 0.0);
  float disc = smoothstep(0.9974 - night * 0.0012, 0.9991, s);
  float halo = pow(s, mix(14.0, 60.0, night)) * mix(0.6, 0.3, night);
  // warm scattering around a low sun
  float low = 1.0 - clamp(sunDir.y * 1.6, 0.0, 1.0);
  col += glow * (halo + disc * mix(2.2, 0.9, night)) + glow * low * pow(s, 3.0) * 0.18 * (1.0 - night);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`

export function createStage(host: HTMLElement, opts: { shadowSize?: number, fov?: number, fogNear?: number, fogFar?: number, far?: number, mood?: StageMood } = {}): Stage {
  const calm = opts.mood === 'calm'
  const palettes = calm ? CALM : PALETTES
  // calm: softer bloom that only catches real light sources, and fewer lit windows at night
  const bloomBase = calm ? 0.03 : 0.08
  const bloomNight = calm ? 0.32 : 0.62
  const litMax = calm ? 0.6 : 0.92
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', stencil: false })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  // neutral tone mapping keeps the projects' brand colours true
  renderer.toneMapping = THREE.NeutralToneMapping
  renderer.toneMappingExposure = 1.0
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.info.autoReset = false // count every pass
  setMaxAnisotropy(renderer.capabilities.getMaxAnisotropy())
  const el = renderer.domElement
  el.style.display = 'block'
  el.style.width = '100%'
  el.style.height = '100%'
  el.style.touchAction = 'none'
  host.appendChild(el)

  const scene = new THREE.Scene()
  scene.background = new THREE.Color()
  scene.fog = new THREE.Fog(0xffffff, opts.fogNear ?? 30, opts.fogFar ?? 80)
  // a tight near/far range keeps depth precision high → no z-fighting at distance
  const camera = new THREE.PerspectiveCamera(opts.fov ?? 32, 1, 0.4, opts.far ?? 260)

  const hemi = new THREE.HemisphereLight(0xffffff, 0x4b5563, 0.5)
  const sun = new THREE.DirectionalLight(0xffffff, 2)
  sun.castShadow = true
  const ss = opts.shadowSize ?? 22
  const SHADOW_RES = 2048
  sun.shadow.mapSize.set(SHADOW_RES, SHADOW_RES)
  sun.shadow.camera.left = -ss
  sun.shadow.camera.right = ss
  sun.shadow.camera.top = ss
  sun.shadow.camera.bottom = -ss
  sun.shadow.camera.near = 1
  sun.shadow.camera.far = 110
  sun.shadow.bias = -0.00035
  sun.shadow.normalBias = 0.025
  sun.shadow.radius = 2.5
  scene.add(hemi, sun, sun.target)

  // ---------- sky dome (also the source of image-based lighting) ----------
  const skyU = {
    top: { value: new THREE.Color() },
    horizon: { value: new THREE.Color() },
    glow: { value: new THREE.Color() },
    ground: { value: new THREE.Color(0x55604e) },
    sunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
    night: { value: 0 },
  }
  const skyMat = new THREE.ShaderMaterial({ uniforms: skyU, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false })
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20), skyMat)
  sky.scale.setScalar(150)
  sky.renderOrder = -10
  sky.frustumCulled = false
  scene.add(sky)

  // environment scene: same sky shader, baked with PMREM when the palette moves
  const envScene = new THREE.Scene()
  const envSky = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), skyMat)
  envSky.scale.setScalar(50)
  envScene.add(envSky)
  const pmrem = new THREE.PMREMGenerator(renderer)
  let envRT: THREE.WebGLRenderTarget | null = null
  let envStamp = -1
  let envTimer = 0
  function bakeEnv() {
    const next = pmrem.fromScene(envScene, 0, 0.5, 120)
    envRT?.dispose()
    envRT = next
    scene.environment = next.texture
  }

  // stars (fade in at night)
  const starGeo = new THREE.BufferGeometry()
  const pts: number[] = []
  const sizes: number[] = []
  for (let i = 0; i < 1100; i++) {
    const th = Math.random() * Math.PI * 2
    const ph = Math.random() * Math.PI * 0.46
    pts.push(Math.cos(th) * Math.sin(ph), Math.cos(ph) * 0.9 + 0.08, Math.sin(th) * Math.sin(ph))
    sizes.push(Math.random())
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
  const starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.5, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })
  const stars = new THREE.Points(starGeo, starMat)
  stars.scale.setScalar(140)
  stars.renderOrder = -9
  stars.frustumCulled = false
  scene.add(stars)

  // ---------- palette easing ----------
  let target = palettes[resolveTod('auto')]
  const cur = { ...target }
  const cSun = new THREE.Color(target.sun)
  const cHemiSky = new THREE.Color(target.hemiSky)
  const cHemiGround = new THREE.Color(target.hemiGround)
  const cFog = new THREE.Color(target.fog)
  const cTop = new THREE.Color(target.top)
  const cHorizon = new THREE.Color(target.horizon)
  const cGlow = new THREE.Color(target.glow)
  let mode: TodMode = 'auto'
  let dimTarget = 0
  let dim = 0
  const tmp = new THREE.Color()
  const sunDir = new THREE.Vector3()
  const lerpAngle = (a: number, b: number, k: number) => a + (b - a) * k

  function applyPalette(k: number) {
    cSun.lerp(tmp.set(target.sun), k)
    cHemiSky.lerp(tmp.set(target.hemiSky), k)
    cHemiGround.lerp(tmp.set(target.hemiGround), k)
    cFog.lerp(tmp.set(target.fog), k)
    cTop.lerp(tmp.set(target.top), k)
    cHorizon.lerp(tmp.set(target.horizon), k)
    cGlow.lerp(tmp.set(target.glow), k)
    for (const key of ['sunI', 'hemiI', 'night', 'envI', 'exposure'] as const) cur[key] += (target[key] - cur[key]) * k
    cur.elev = lerpAngle(cur.elev, target.elev, k)
    cur.azim = lerpAngle(cur.azim, target.azim, k)
    dim += (dimTarget - dim) * k
    // dimming matters most in daylight; at night the palette is already dark
    const shade = 1 - dim * (0.05 + 0.2 * (1 - cur.night))
    sun.color.copy(cSun)
    sun.intensity = cur.sunI * shade
    hemi.color.copy(cHemiSky)
    hemi.groundColor.copy(cHemiGround)
    hemi.intensity = cur.hemiI
    skyU.top.value.copy(cTop).multiplyScalar(shade)
    skyU.horizon.value.copy(cHorizon).multiplyScalar(shade)
    skyU.glow.value.copy(cGlow).multiplyScalar(shade)
    skyU.ground.value.copy(cHemiGround).multiplyScalar(0.9)
    ;(scene.background as THREE.Color).copy(skyU.horizon.value)
    ;(scene.fog as THREE.Fog).color.copy(cFog).multiplyScalar(shade)
    skyU.night.value = cur.night
    scene.environmentIntensity = cur.envI
    starMat.opacity = Math.max(0, cur.night - 0.4) * 1.5
    renderer.toneMappingExposure = cur.exposure * (1 - dim * 0.06)
    sunDir.set(Math.cos(cur.elev) * Math.cos(cur.azim), Math.sin(cur.elev), Math.cos(cur.elev) * Math.sin(cur.azim)).normalize()
    skyU.sunDir.value.copy(sunDir)
  }
  applyPalette(1)

  function setTod(m: TodMode) {
    mode = m
    target = palettes[resolveTod(mode)]
  }
  function setDim(v: number) {
    dimTarget = THREE.MathUtils.clamp(v, 0, 1)
  }

  // ---------- texel-snapped sun ----------
  const lightRight = new THREE.Vector3()
  const lightUp = new THREE.Vector3()
  const snapped = new THREE.Vector3()
  const worldUp = new THREE.Vector3(0, 1, 0)
  const texel = (ss * 2) / SHADOW_RES
  function aimSun(focus: THREE.Vector3) {
    lightRight.crossVectors(worldUp, sunDir).normalize()
    lightUp.crossVectors(sunDir, lightRight).normalize()
    const fx = Math.round(focus.dot(lightRight) / texel) * texel
    const fy = Math.round(focus.dot(lightUp) / texel) * texel
    const fz = focus.dot(sunDir)
    snapped.copy(lightRight).multiplyScalar(fx).addScaledVector(lightUp, fy).addScaledVector(sunDir, fz)
    sun.target.position.copy(snapped)
    sun.position.copy(snapped).addScaledVector(sunDir, 45)
    sun.target.updateMatrixWorld()
  }

  // ---------- post: MSAA composer + bloom (desktop only, always on) ----------
  const usePost = () => W >= 640
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 })
  const composer = new EffectComposer(renderer, rt)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0, calm ? 0.4 : 0.5, calm ? 0.9 : 0.86)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  const raycaster = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  function pick(ev: { clientX: number, clientY: number }, targets: THREE.Object3D[]) {
    const rect = el.getBoundingClientRect()
    ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1
    ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1
    raycaster.setFromCamera(ndc, camera)
    return raycaster.intersectObjects(targets, true)[0] ?? null
  }

  let W = 1
  let H = 1
  const pv = new THREE.Vector3()
  function project(v: THREE.Vector3) {
    pv.copy(v).project(camera)
    return { x: (pv.x + 1) / 2 * W, y: (1 - pv.y) / 2 * H, visible: pv.z < 1 && pv.z > -1 }
  }

  function resize() {
    W = host.clientWidth || 1
    H = host.clientHeight || 1
    renderer.setSize(W, H, false)
    composer.setPixelRatio(renderer.getPixelRatio())
    composer.setSize(W, H)
    bloom.resolution.set(W / 2, H / 2)
    camera.aspect = W / H
    camera.updateProjectionMatrix()
  }
  resize()
  const ro = new ResizeObserver(resize)
  ro.observe(host)

  let raf = 0
  let disposed = false
  let last = performance.now()
  let clock = 0
  let autoCheck = 0
  let bloomStrength = 0
  function start(frame: (dt: number, t: number) => void) {
    const loop = () => {
      if (disposed) return
      raf = requestAnimationFrame(loop)
      const now = performance.now()
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      if (document.hidden) return
      renderer.info.reset()
      clock += dt
      autoCheck += dt
      if (mode === 'auto' && autoCheck > 30) {
        autoCheck = 0
        target = palettes[resolveTod('auto')]
      }
      applyPalette(Math.min(1, dt * 2.5))
      tickFx(clock, cur.night, litMax)
      // re-bake the environment only when the sky has visibly changed
      envTimer += dt
      const stamp = Math.round(cur.night * 20) * 1000 + Math.round(cur.elev * 20) + Math.round(dim * 8) * 100000
      if (stamp !== envStamp && envTimer > 0.35) {
        envStamp = stamp
        envTimer = 0
        bakeEnv()
      }
      frame(dt, clock)
      sky.position.copy(camera.position)
      stars.position.copy(camera.position)
      if (usePost()) {
        bloomStrength += ((bloomBase + cur.night * bloomNight) - bloomStrength) * Math.min(1, dt * 3)
        bloom.strength = bloomStrength
        bloom.enabled = bloomStrength > 0.02
        composer.render()
      }
      else renderer.render(scene, camera)
    }
    bakeEnv()
    // compile every shader while the loader is still up (no first-frame hitch)
    renderer.compileAsync(scene, camera).catch(() => {}).finally(() => {
      last = performance.now()
      loop()
    })
  }

  function dispose() {
    disposed = true
    cancelAnimationFrame(raf)
    ro.disconnect()
    scene.traverse((obj) => {
      const o = obj as unknown as { geometry?: THREE.BufferGeometry, material?: THREE.Material | THREE.Material[] }
      o.geometry?.dispose()
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : []
      for (const m of mats) {
        for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose()
        m.dispose()
      }
    })
    envRT?.dispose()
    pmrem.dispose()
    composer.dispose()
    rt.dispose()
    renderer.dispose()
    el.remove()
  }

  return {
    renderer,
    scene,
    camera,
    sun,
    night: () => cur.night,
    setTod,
    setDim,
    aimSun,
    pick,
    project,
    size: () => ({ w: W, h: H }),
    start,
    dispose,
  }
}

export const easeInOut = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2)

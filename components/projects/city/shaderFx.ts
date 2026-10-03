/**
 * Small shader & texture toolkit for the city (no external assets):
 * - global uniforms (time, wind, how many windows are lit)
 * - `patchWindows`: facade windows switch on one by one at dusk (each window
 *   carries its own threshold in the roughness map's blue channel)
 * - `patchFoliage`: leaves sway in the wind (vertex shader)
 * - procedural, tileable ground textures mapped in world space: asphalt,
 *   pavers, grass, concrete, and an animated water normal map
 */
import * as THREE from 'three'

export const fx = {
  uTime: { value: 0 },
  uWind: { value: 1 },
  /** 0 = every window dark … 1 = every window with a light lit */
  uLit: { value: 0 },
}

let maxAniso = 8
export function setMaxAnisotropy(n: number) {
  maxAniso = Math.max(1, Math.min(16, n))
}
export const anisotropy = () => maxAniso

/**
 * update once per frame; `litMax` = share of windows lit in deep night
 * (~8% stay dark by default)
 */
export function tickFx(t: number, night: number, litMax = 0.92) {
  fx.uTime.value = t
  // windows start switching on around dusk
  fx.uLit.value = THREE.MathUtils.clamp((night - 0.12) / 0.7, 0, 1) * litMax
}

/**
 * Windows light up progressively: requires `emissiveMap` + `roughnessMap`
 * whose BLUE channel stores each window's switch-on threshold (0..1).
 * `force` (0..1) keeps windows lit regardless of time (smart-light houses).
 */
export function patchWindows(m: THREE.MeshStandardMaterial, force?: { value: number }) {
  m.userData.forceLit = force ?? { value: 0 }
  m.userData.patched = true
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uLit = fx.uLit
    shader.uniforms.uForceLit = m.userData.forceLit
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uLit;\nuniform float uForceLit;')
      .replace('#include <emissivemap_fragment>', /* glsl */`
#ifdef USE_EMISSIVEMAP
  vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
  #ifdef USE_ROUGHNESSMAP
    float litTh = texelRoughness.b;
  #else
    float litTh = 0.5;
  #endif
  float litOn = smoothstep( litTh - 0.035, litTh + 0.035, max( uLit, uForceLit ) );
  totalEmissiveRadiance *= emissiveColor.rgb * litOn;
#endif`)
  }
  m.customProgramCacheKey = () => 'city-windows'
  return m
}

/** leaves & bushes sway with the wind; amplitude grows with height */
export function patchFoliage(m: THREE.MeshStandardMaterial) {
  m.userData.patched = true
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = fx.uTime
    shader.uniforms.uWind = fx.uWind
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uWind;')
      .replace('#include <begin_vertex>', /* glsl */`
#include <begin_vertex>
{
  vec4 wpF = modelMatrix * vec4( transformed, 1.0 );
  float hF = clamp( wpF.y - 0.28, 0.0, 1.4 );
  float phF = wpF.x * 0.73 + wpF.z * 0.51;
  float gust = 0.65 + 0.35 * sin( uTime * 0.35 + wpF.x * 0.05 );
  transformed.x += sin( uTime * 1.7 + phF ) * 0.03 * hF * uWind * gust;
  transformed.z += cos( uTime * 1.3 + phF * 1.31 ) * 0.022 * hF * uWind * gust;
  transformed.y += sin( uTime * 2.3 + phF * 2.0 ) * 0.006 * hF;
}`)
  }
  m.customProgramCacheKey = () => 'city-foliage'
  return m
}

// ---------------------------------------------------------------------------
// procedural textures
// ---------------------------------------------------------------------------

function canvas(size: number) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  return { c, g: c.getContext('2d')! }
}

function repeatTex(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.anisotropy = maxAniso
  return t
}

/** cheap deterministic value noise */
function rng(seed: number) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

function speckle(g: CanvasRenderingContext2D, size: number, count: number, colors: string[], rMin: number, rMax: number, seed: number) {
  const r = rng(seed)
  for (let i = 0; i < count; i++) {
    g.fillStyle = colors[Math.floor(r() * colors.length)]!
    const x = r() * size
    const y = r() * size
    const rad = rMin + r() * (rMax - rMin)
    // draw wrapped so the texture tiles seamlessly
    for (const dx of [0, -size, size]) {
      for (const dy of [0, -size, size]) {
        g.beginPath()
        g.arc(x + dx, y + dy, rad, 0, Math.PI * 2)
        g.fill()
      }
    }
  }
}

const cache = new Map<string, THREE.Texture>()
function cached(key: string, make: () => THREE.Texture) {
  let t = cache.get(key)
  if (!t) {
    t = make()
    cache.set(key, t)
  }
  return t
}

export function clearFxCaches() {
  cache.forEach(t => t.dispose())
  cache.clear()
}

/** asphalt: fine aggregate + patches (1 tile = 2 world units) */
export const asphaltTexture = () => cached('asphalt', () => {
  const { c, g } = canvas(512)
  g.fillStyle = '#3a3f47'
  g.fillRect(0, 0, 512, 512)
  speckle(g, 512, 90, ['rgba(20,22,26,0.18)', 'rgba(90,96,106,0.14)'], 18, 60, 3)
  speckle(g, 512, 5200, ['rgba(255,255,255,0.08)', 'rgba(0,0,0,0.16)', 'rgba(140,146,156,0.1)'], 0.6, 1.6, 7)
  return repeatTex(c)
})

/** sidewalk pavers: soft grid of 0.25-unit slabs */
export const paversTexture = () => cached('pavers', () => {
  const { c, g } = canvas(256)
  g.fillStyle = '#bcc2c9'
  g.fillRect(0, 0, 256, 256)
  const r = rng(11)
  const n = 8
  const s = 256 / n
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const v = 186 + Math.floor(r() * 20)
      g.fillStyle = `rgb(${v},${v + 4},${v + 9})`
      g.fillRect(x * s + 1.5, y * s + 1.5, s - 3, s - 3)
    }
  }
  speckle(g, 256, 900, ['rgba(0,0,0,0.05)', 'rgba(255,255,255,0.08)'], 0.5, 1.2, 5)
  return repeatTex(c)
})

/** grass: two greens + blades speckle */
export const grassTexture = () => cached('grass', () => {
  const { c, g } = canvas(256)
  g.fillStyle = '#7fb164'
  g.fillRect(0, 0, 256, 256)
  speckle(g, 256, 70, ['rgba(70,120,60,0.25)', 'rgba(150,190,110,0.22)'], 10, 34, 13)
  speckle(g, 256, 3200, ['rgba(40,90,40,0.28)', 'rgba(170,210,120,0.3)', 'rgba(95,150,70,0.3)'], 0.5, 1.4, 17)
  return repeatTex(c)
})

/** light concrete for lots and plazas */
export const concreteTexture = () => cached('concrete', () => {
  const { c, g } = canvas(256)
  g.fillStyle = '#e4e2df'
  g.fillRect(0, 0, 256, 256)
  speckle(g, 256, 40, ['rgba(0,0,0,0.035)', 'rgba(255,255,255,0.06)'], 14, 40, 19)
  speckle(g, 256, 1800, ['rgba(0,0,0,0.06)', 'rgba(255,255,255,0.1)'], 0.5, 1.1, 23)
  // expansion joints every tile edge
  g.fillStyle = 'rgba(0,0,0,0.07)'
  g.fillRect(0, 0, 256, 2)
  g.fillRect(0, 0, 2, 256)
  return repeatTex(c)
})

/** tileable water normal map (sum of integer-frequency waves) */
export const waterNormalTexture = () => cached('waterN', () => {
  const S = 128
  const { c, g } = canvas(S)
  const img = g.createImageData(S, S)
  const h = (x: number, y: number) => {
    const u = (x / S) * Math.PI * 2
    const v = (y / S) * Math.PI * 2
    return Math.sin(u * 3 + v) * 0.5 + Math.sin(u * 5 - v * 4) * 0.3 + Math.cos(u * 2 + v * 7) * 0.25 + Math.sin(u * 9 + v * 3) * 0.12
  }
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = h(x + 1, y) - h(x - 1, y)
      const dy = h(x, y + 1) - h(x, y - 1)
      const n = new THREE.Vector3(-dx * 2.2, -dy * 2.2, 1).normalize()
      const i = (y * S + x) * 4
      img.data[i] = (n.x * 0.5 + 0.5) * 255
      img.data[i + 1] = (n.y * 0.5 + 0.5) * 255
      img.data[i + 2] = (n.z * 0.5 + 0.5) * 255
      img.data[i + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  return repeatTex(c, false)
})

/** soft contact-shadow blob (ambient occlusion under buildings/trees) */
export const aoTexture = () => cached('ao', () => {
  const { c, g } = canvas(128)
  const grd = g.createRadialGradient(64, 64, 10, 64, 64, 64)
  grd.addColorStop(0, 'rgba(0,0,0,0.55)')
  grd.addColorStop(0.55, 'rgba(0,0,0,0.28)')
  grd.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
})

/** rounded-rectangle contact shadow for box footprints */
export const aoBoxTexture = () => cached('aoBox', () => {
  const { c, g } = canvas(128)
  // stacked translucent rects = soft falloff (no canvas filter needed)
  for (let i = 0; i < 26; i++) {
    const m = 3 + i * 1.5
    g.fillStyle = 'rgba(0,0,0,0.026)'
    g.fillRect(m, m, 128 - m * 2, 128 - m * 2)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
})

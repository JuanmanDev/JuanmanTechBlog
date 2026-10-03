/** Shared UI types for the city views. */
export interface CityPin {
  id: string
  title: string
  subtitle?: string
  color: string
  glyph: string[]
  kind?: 'project' | 'bus' | 'speech'
}

export interface CityToast {
  id: number
  tone: 'info' | 'warn' | 'good' | 'bad'
  text: string
}

export interface MinimapLayout {
  /** half-size of the square world in units */
  extent: number
  roads: { x: number, z: number, w: number, d: number }[]
  lots: { id: string, x: number, z: number, color: string, title: string }[]
  parks: { x: number, z: number }[]
}

export interface MinimapDynamic {
  buses: [number, number][]
  robber: [number, number] | null
  police: [number, number] | null
  /** camera footprint on the ground (4 corners) */
  view: [number, number][]
}

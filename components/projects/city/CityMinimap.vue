<script setup lang="ts">
/**
 * 2D minimap of the grid city: roads, parks and every project lot, plus live
 * buses, the robber, the police and the camera footprint. Click a lot to open
 * it, or anywhere else to pan the camera there. Dynamic bits are written
 * straight to the SVG (no reactive churn).
 */
import type { MinimapDynamic, MinimapLayout } from './types'

const props = defineProps<{
  layout: MinimapLayout
  selectedId: string | null
  loc: 'en' | 'es'
}>()

const emit = defineEmits<{
  (e: 'pick', p: { id?: string, x: number, z: number }): void
}>()

const svgRef = ref<SVGSVGElement | null>(null)
const viewRef = ref<SVGPolygonElement | null>(null)
const robberRef = ref<SVGGElement | null>(null)
const policeRef = ref<SVGGElement | null>(null)
const busRefs: SVGCircleElement[] = []
const setBus = (i: number, el: unknown) => {
  if (el instanceof SVGCircleElement) busRefs[i] = el
}
const hover = ref<string | null>(null)
const E = props.layout.extent + 1
const vb = `${-E} ${-E} ${E * 2} ${E * 2}`
const LOT = 2.4

function update(d: MinimapDynamic) {
  viewRef.value?.setAttribute('points', d.view.map(([x, z]) => `${x.toFixed(2)},${z.toFixed(2)}`).join(' '))
  d.buses.forEach(([x, z], i) => {
    busRefs[i]?.setAttribute('cx', x.toFixed(2))
    busRefs[i]?.setAttribute('cy', z.toFixed(2))
  })
  const place = (el: SVGGElement | null, p: [number, number] | null) => {
    if (!el) return
    el.style.display = p ? '' : 'none'
    if (p) el.setAttribute('transform', `translate(${p[0].toFixed(2)} ${p[1].toFixed(2)})`)
  }
  place(robberRef.value, d.robber)
  place(policeRef.value, d.police)
}
defineExpose({ update })

function onClick(ev: MouseEvent) {
  const svg = svgRef.value
  if (!svg) return
  const r = svg.getBoundingClientRect()
  const x = ((ev.clientX - r.left) / r.width) * E * 2 - E
  const z = ((ev.clientY - r.top) / r.height) * E * 2 - E
  const lot = props.layout.lots.find(l => Math.abs(l.x - x) < LOT / 2 && Math.abs(l.z - z) < LOT / 2)
  emit('pick', lot ? { id: lot.id, x, z } : { x, z })
}
const hovered = computed(() => props.layout.lots.find(l => l.id === hover.value) ?? null)
</script>

<template>
  <div class="pointer-events-auto select-none">
    <div class="overflow-hidden rounded-2xl bg-white/75 p-1.5 shadow-xl ring-1 ring-black/5 backdrop-blur-md dark:bg-neutral-900/75 dark:ring-white/10">
      <svg
        ref="svgRef"
        :viewBox="vb"
        class="h-44 w-44 cursor-crosshair"
        role="img"
        :aria-label="loc === 'es' ? 'Minimapa de la ciudad' : 'City minimap'"
        @click="onClick"
      >
        <rect :x="-E" :y="-E" :width="E * 2" :height="E * 2" rx="2" class="fill-[#c9d3b8] dark:fill-[#1f2a1f]" />
        <rect v-for="(p, i) in layout.parks" :key="'p' + i" :x="p.x - 1.47" :y="p.z - 1.47" width="2.94" height="2.94" rx="0.4" class="fill-[#86b86b] dark:fill-[#2f5a2f]" />
        <rect v-for="(r, i) in layout.roads" :key="'r' + i" :x="r.x - r.w / 2" :y="r.z - r.d / 2" :width="r.w" :height="r.d" class="fill-[#3a3f47]" />
        <g v-for="l in layout.lots" :key="l.id" @mouseenter="hover = l.id" @mouseleave="hover = null">
          <rect
            :x="l.x - LOT / 2" :y="l.z - LOT / 2" :width="LOT" :height="LOT" rx="0.5"
            :fill="'#' + l.color"
            :stroke="selectedId === l.id ? '#fff' : 'rgba(0,0,0,0.25)'"
            :stroke-width="selectedId === l.id ? 0.5 : 0.15"
          />
          <title>{{ l.title }}</title>
        </g>
        <polygon ref="viewRef" points="" class="fill-white/25 stroke-white" stroke-width="0.3" stroke-linejoin="round" />
        <circle v-for="i in 3" :key="'b' + i" :ref="el => setBus(i - 1, el)" r="0.55" cx="-99" cy="-99" class="fill-[#dc2626] stroke-white" stroke-width="0.2" />
        <g ref="robberRef" style="display: none">
          <circle r="1.6" class="animate-ping fill-red-500/50" style="transform-box: fill-box; transform-origin: center" />
          <circle r="0.7" class="fill-red-600 stroke-white" stroke-width="0.2" />
        </g>
        <g ref="policeRef" style="display: none">
          <circle r="0.7" class="fill-blue-600 stroke-white" stroke-width="0.2" />
        </g>
      </svg>
      <div class="flex h-5 items-center justify-between px-1 text-[10px] font-medium text-neutral-600 dark:text-neutral-300">
        <span class="truncate">{{ hovered ? hovered.title : (loc === 'es' ? 'Clic para ir' : 'Click to go') }}</span>
        <span class="flex items-center gap-1"><span class="inline-block h-2 w-2 rounded-full bg-red-600" />bus</span>
      </div>
    </div>
  </div>
</template>

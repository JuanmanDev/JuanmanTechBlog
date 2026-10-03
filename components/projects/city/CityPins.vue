<script setup lang="ts">
/**
 * Google-Maps-like HTML pins floating over the 3D city.
 * The parent projects world anchors every frame and calls `place()`,
 * which writes transforms straight to the DOM (no reactive churn).
 */
import type { CityPin } from './types'

const props = defineProps<{
  pins: CityPin[]
  /** ids currently "advertised" (visible) */
  shown: string[]
  selectedId?: string | null
  /** the one pin drawn as the main, larger label (street view) */
  heroId?: string | null
  /**
   * keep pins below this y (CSS px) instead of hiding them when their anchor
   * projects too high (e.g. under the HUD)
   */
  clampTop?: number
}>()

const emit = defineEmits<{
  (e: 'select', id: string): void
  (e: 'hover', id: string | null): void
}>()

const els = new Map<string, HTMLElement>()
function setEl(id: string, el: unknown) {
  if (el instanceof HTMLElement) els.set(id, el)
  else els.delete(id)
}

/**
 * Pins hang above their anchor (~46px tall); with the anchor closer to the top
 * than this they would slide under the fixed site header (64px), so hide them.
 */
const TOP_SAFE = 110

function place(id: string, x: number, y: number, visible: boolean) {
  const el = els.get(id)
  if (!el) return
  const top = props.clampTop
  const yy = top === undefined ? y : Math.max(y, top)
  el.style.transform = `translate3d(${x.toFixed(1)}px, ${yy.toFixed(1)}px, 0)`
  el.style.visibility = visible && (top !== undefined || y > TOP_SAFE) ? 'visible' : 'hidden'
}

defineExpose({ place })

const shownSet = computed(() => new Set(props.shown))
</script>

<template>
  <div class="absolute inset-0 overflow-hidden pointer-events-none select-none">
    <div
      v-for="p in pins"
      :key="p.id"
      :ref="el => setEl(p.id, el)"
      class="absolute left-0 top-0 will-change-transform"
      style="visibility: hidden"
    >
      <div
        class="pin -translate-x-1/2 -translate-y-full"
        :class="[
          shownSet.has(p.id) || selectedId === p.id ? 'pin-on' : 'pin-off',
          selectedId === p.id ? 'pin-selected' : '',
        ]"
      >
        <!-- bus tracking badge -->
        <div
          v-if="p.kind === 'bus'"
          class="flex items-center gap-1 rounded-full pl-1 pr-2 py-0.5 text-[10px] font-bold text-white shadow-lg ring-2 ring-white/80"
          :style="{ backgroundColor: '#' + p.color }"
        >
          <span class="relative flex h-2 w-2">
            <span class="absolute inline-flex h-full w-full motion-safe:animate-ping rounded-full bg-white opacity-75" />
            <span class="relative inline-flex h-2 w-2 rounded-full bg-white" />
          </span>
          {{ p.title }}
        </div>

        <!-- smart-speaker speech bubble -->
        <div
          v-else-if="p.kind === 'speech'"
          class="relative flex max-w-[240px] items-start gap-2 rounded-2xl rounded-bl-sm bg-white/95 px-3 py-2 shadow-xl ring-2 dark:bg-neutral-900/95"
          :style="{ '--tw-ring-color': '#' + p.color }"
        >
          <span class="relative mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full" :style="{ backgroundColor: '#' + p.color }">
            <span class="absolute inset-0 motion-safe:animate-ping rounded-full opacity-60" :style="{ backgroundColor: '#' + p.color }" />
            <svg viewBox="0 0 24 24" class="relative h-3.5 w-3.5 fill-white"><path v-for="(d, i) in p.glyph" :key="i" :d="d" /></svg>
          </span>
          <span class="flex flex-col leading-tight">
            <span class="text-[12px] font-semibold text-neutral-900 dark:text-white">{{ p.title }}</span>
            <span class="text-[11px] text-neutral-600 dark:text-neutral-300">{{ p.subtitle }}</span>
          </span>
        </div>

        <!-- main label of the focused building (street view) -->
        <button
          v-else-if="heroId === p.id"
          type="button"
          class="pointer-events-auto flex items-center gap-2.5 rounded-2xl bg-white/95 py-2 pl-2 pr-3.5 shadow-xl ring-2 backdrop-blur transition-transform motion-safe:hover:scale-[1.03] dark:bg-neutral-900/95"
          :style="{ '--tw-ring-color': '#' + p.color + '73' }"
          @click.stop="emit('select', p.id)"
          @pointerenter="emit('hover', p.id)"
          @pointerleave="emit('hover', null)"
        >
          <span
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-inner"
            :style="{ backgroundColor: '#' + p.color }"
          >
            <svg viewBox="0 0 24 24" class="h-6 w-6 fill-white"><path v-for="(d, i) in p.glyph" :key="i" :d="d" /></svg>
          </span>
          <span class="flex flex-col items-start text-left leading-snug">
            <span class="whitespace-nowrap text-[15px] font-bold text-neutral-900 dark:text-white">{{ p.title }}</span>
            <span v-if="p.subtitle" class="line-clamp-2 max-w-[min(260px,58vw)] text-[12px] text-neutral-600 dark:text-neutral-300">{{ p.subtitle }}</span>
          </span>
        </button>

        <!-- project ad bubble -->
        <button
          v-else
          type="button"
          class="pointer-events-auto group flex items-center gap-2 rounded-2xl bg-white/95 dark:bg-neutral-900/95 pl-1.5 pr-3 py-1.5 shadow-xl ring-1 ring-black/5 dark:ring-white/10 backdrop-blur transition-transform hover:scale-105"
          @click.stop="emit('select', p.id)"
          @pointerenter="emit('hover', p.id)"
          @pointerleave="emit('hover', null)"
        >
          <span
            class="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl shadow-inner"
            :style="{ backgroundColor: '#' + p.color }"
          >
            <svg viewBox="0 0 24 24" class="h-5 w-5 fill-white"><path v-for="(d, i) in p.glyph" :key="i" :d="d" /></svg>
          </span>
          <span class="flex flex-col items-start text-left leading-tight">
            <span class="text-[13px] font-semibold text-neutral-900 dark:text-white whitespace-nowrap">{{ p.title }}</span>
            <span v-if="p.subtitle" class="text-[10.5px] text-neutral-500 dark:text-neutral-400 max-w-[190px] truncate">{{ p.subtitle }}</span>
          </span>
        </button>
        <!-- pointer tail -->
        <div
          v-if="!p.kind || p.kind === 'project'"
          class="mx-auto h-3 w-3 -mt-1.5 rotate-45 bg-white/95 dark:bg-neutral-900/95 ring-1 ring-black/5 dark:ring-white/10"
          style="clip-path: polygon(100% 0, 100% 100%, 0 100%)"
        />
        <div
          v-if="!p.kind || p.kind === 'project'"
          class="mx-auto mt-0.5 h-1.5 w-1.5 rounded-full"
          :style="{ backgroundColor: '#' + p.color, boxShadow: '0 0 0 4px #' + p.color + '44' }"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.pin {
  transform-origin: 50% 100%;
  transition: opacity 0.35s ease, scale 0.45s cubic-bezier(0.34, 1.56, 0.64, 1), translate 0.45s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.pin-off {
  opacity: 0;
  scale: 0.6;
  pointer-events: none;
}
.pin-off :deep(button) {
  pointer-events: none;
}
.pin-on {
  opacity: 1;
  scale: 1;
}
.pin-selected {
  scale: 1.12;
}
@media (prefers-reduced-motion: reduce) {
  .pin {
    transition: opacity 0.2s ease;
  }
}
</style>

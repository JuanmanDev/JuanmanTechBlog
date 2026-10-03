<script setup lang="ts">
/**
 * Bottom carousel strip: the focused item as a pill + a row of icons for every
 * building and cloud. Used by both city views.
 */
import type { CityProject } from './cityData'

const props = defineProps<{
  items: CityProject[]
  extras?: CityProject[]
  activeId: string | null
  loc: 'en' | 'es'
  /** text for the pill action */
  hint?: string
  /** what the pill says next to the title (default: the subtitle) */
  caption?: 'subtitle' | 'feature'
}>()

const emit = defineEmits<{
  (e: 'pick' | 'open', id: string): void
}>()

const active = computed(() => [...props.items, ...(props.extras ?? [])].find(p => p.id === props.activeId) ?? null)
const captionText = computed(() => {
  const p = active.value
  if (!p) return ''
  const src = props.caption === 'feature' ? p.feature : p.subtitle
  return src[props.loc] ?? src.en
})
const rowRef = ref<HTMLElement | null>(null)

watch(() => props.activeId, async (id) => {
  await nextTick()
  const el = rowRef.value?.querySelector<HTMLElement>(`[data-id="${id}"]`)
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  el?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', inline: 'center', block: 'nearest' })
})
</script>

<template>
  <div class="pointer-events-auto flex w-[min(94vw,820px)] flex-col items-center gap-2">
    <Transition name="swap" mode="out-in">
      <button
        v-if="active"
        :key="active.id"
        type="button"
        class="flex max-w-full items-center gap-2 rounded-full bg-white/92 py-1.5 pl-1.5 pr-4 shadow-xl ring-1 ring-black/5 backdrop-blur transition hover:scale-[1.03] dark:bg-neutral-900/92 dark:ring-white/10"
        @click="emit('open', active.id)"
      >
        <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full" :style="{ backgroundColor: '#' + active.color }">
          <svg viewBox="0 0 24 24" class="h-4 w-4 fill-white"><path v-for="(d, i) in active.glyph" :key="i" :d="d" /></svg>
        </span>
        <span class="truncate text-sm font-semibold text-neutral-900 sm:shrink-0 dark:text-white">{{ active.title }}</span>
        <span class="hidden truncate text-xs text-neutral-500 sm:inline dark:text-neutral-400" :title="captionText">· {{ captionText }}</span>
        <span v-if="hint" class="hidden shrink-0 text-xs font-medium text-primary-600 sm:inline dark:text-primary-400">{{ hint }}</span>
      </button>
    </Transition>
    <div ref="rowRef" class="strip flex max-w-full items-center gap-1.5 overflow-x-auto rounded-full bg-neutral-900/70 px-2.5 py-2 backdrop-blur dark:bg-white/15">
      <button
        v-for="p in items"
        :key="p.id"
        :data-id="p.id"
        type="button"
        class="flex h-7 shrink-0 items-center justify-center rounded-full transition-all duration-300"
        :class="p.id === activeId ? 'w-12 ring-2 ring-white' : 'w-7 opacity-70 hover:opacity-100 hover:scale-110'"
        :style="{ backgroundColor: '#' + p.color }"
        :title="p.title"
        :aria-label="p.title"
        :aria-current="p.id === activeId"
        @click="emit('pick', p.id)"
      >
        <svg viewBox="0 0 24 24" class="h-3.5 w-3.5 fill-white"><path v-for="(d, k) in p.glyph" :key="k" :d="d" /></svg>
      </button>
      <template v-if="extras?.length">
        <span class="mx-1 h-5 w-px shrink-0 bg-white/30" />
        <button
          v-for="p in extras"
          :key="p.id"
          :data-id="p.id"
          type="button"
          class="flex h-7 shrink-0 items-center justify-center rounded-full bg-white transition-all duration-300"
          :class="p.id === activeId ? 'w-12 ring-2 ring-white' : 'w-7 opacity-80 hover:opacity-100 hover:scale-110'"
          :title="p.title"
          :aria-label="p.title"
          @click="emit('pick', p.id)"
        >
          <svg viewBox="0 0 24 24" class="h-3.5 w-3.5" :style="{ fill: '#' + p.color }"><path v-for="(d, k) in p.glyph" :key="k" :d="d" /></svg>
        </button>
      </template>
    </div>
  </div>
</template>

<style scoped>
.strip {
  scrollbar-width: none;
}
.strip::-webkit-scrollbar {
  display: none;
}
.swap-enter-active,
.swap-leave-active {
  transition: opacity 0.2s ease, transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.swap-enter-from {
  opacity: 0;
  transform: translateY(8px) scale(0.95);
}
.swap-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.97);
}
@media (prefers-reduced-motion: reduce) {
  .swap-enter-active,
  .swap-leave-active {
    transition: opacity 0.15s ease;
  }
  .swap-enter-from,
  .swap-leave-to {
    transform: none;
  }
}
</style>

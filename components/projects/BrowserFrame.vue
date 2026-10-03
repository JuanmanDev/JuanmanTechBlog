<script setup lang="ts">
/**
 * Browser window mockup with a live screenshot inside, optional carousel
 * dots overlay, and graceful fallback to a static project image.
 *
 * `pan` shows the capture at its natural height and slowly scrolls through
 * it (Ken Burns style) while `playing` is true; it is paused otherwise and
 * disabled under prefers-reduced-motion.
 */
const props = defineProps<{
  url: string
  title?: string
  screenshotUrl?: string
  fallbackImage?: string
  alt?: string
  showDots?: boolean
  pan?: boolean
  playing?: boolean
}>()

const emit = defineEmits<{
  (e: 'loaded' | 'error'): void
}>()

const imgError = ref(false)
const imgLoaded = ref(false)

// reset loading state whenever the shot changes
watch(() => props.screenshotUrl, () => {
  imgError.value = false
})

function onError() {
  imgError.value = true
  emit('error')
}

function onLoaded() {
  imgLoaded.value = true
  emit('loaded')
}

const host = computed(() => {
  try {
    return new URL(props.url).host.replace(/^www\./, '')
  }
  catch {
    return props.url
  }
})

const showLive = computed(() => props.screenshotUrl && !imgError.value)
const imgKey = computed(() => props.screenshotUrl ?? props.fallbackImage ?? 'none')
const imgClass = computed(() => [
  props.pan
    ? ['bf-pan transition-opacity duration-700', props.playing ? 'bf-pan--play' : '']
    : 'absolute inset-0 w-full h-full object-cover object-top transition-all duration-700',
  imgLoaded.value ? 'opacity-100' : 'opacity-0',
])
</script>

<template>
  <div class="browser-frame group rounded-xl ring-1 ring-neutral-300/80 dark:ring-neutral-700/80 bg-neutral-100 dark:bg-neutral-900 shadow-lg shadow-neutral-900/5 dark:shadow-black/40 overflow-hidden">
    <!-- chrome bar -->
    <div class="flex items-center gap-2 px-3 py-2 bg-neutral-200/80 dark:bg-neutral-800/80 border-b border-neutral-300/70 dark:border-neutral-700/70">
      <span class="w-2.5 h-2.5 rounded-full bg-red-400 group-hover:bg-red-500 transition-colors" />
      <span class="w-2.5 h-2.5 rounded-full bg-yellow-400 group-hover:bg-yellow-500 transition-colors" />
      <span class="w-2.5 h-2.5 rounded-full bg-green-400 group-hover:bg-green-500 transition-colors" />
      <div class="flex-1 flex items-center gap-1.5 mx-2 px-3 py-1 rounded-md bg-white/90 dark:bg-neutral-900/90 ring-1 ring-neutral-300/60 dark:ring-neutral-700/60 text-xs text-neutral-600 dark:text-neutral-300 min-w-0">
        <UIcon name="i-heroicons-lock-closed" class="w-3 h-3 flex-shrink-0 text-green-600" />
        <span class="truncate">{{ host }}</span>
      </div>
      <UIcon name="i-heroicons-arrow-path" class="w-3.5 h-3.5 text-neutral-400" />
    </div>
    <!-- viewport -->
    <div class="relative aspect-video bg-white dark:bg-neutral-950 overflow-hidden" :class="pan ? 'bf-viewport' : ''">
      <!-- skeleton -->
      <div
        v-if="!imgLoaded"
        class="absolute inset-0 animate-pulse bg-gradient-to-br from-neutral-100 to-neutral-200 dark:from-neutral-900 dark:to-neutral-800 flex items-center justify-center z-10"
      >
        <UIcon name="i-heroicons-photo" class="w-10 h-10 text-neutral-300 dark:text-neutral-700" />
      </div>

      <img
        v-if="showLive"
        :key="imgKey"
        :src="screenshotUrl"
        :alt="alt || title || 'project screenshot'"
        :class="imgClass"
        loading="lazy"
        decoding="async"
        draggable="false"
        @error="onError"
        @load="onLoaded"
      >
      <img
        v-else-if="fallbackImage"
        :key="imgKey + '-fb'"
        :src="fallbackImage"
        :alt="alt || title || 'project screenshot'"
        :class="imgClass"
        loading="lazy"
        decoding="async"
        draggable="false"
        @error="onError"
        @load="onLoaded"
      >

      <!-- live badge -->
      <span
        v-if="showLive"
        class="absolute top-2 right-2 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-green-500/90 text-white flex items-center gap-1 backdrop-blur-sm z-20"
      >
        <span class="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
        live
      </span>

      <!-- carousel dots (parent-driven) -->
      <div
        v-if="showDots"
        class="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex gap-1.5 z-20"
      >
        <slot name="dots" />
      </div>
    </div>
  </div>
</template>

<style scoped>
/* pan mode: the capture keeps its natural height and scrolls through the
   frame; 100cqh is the frame height, so the pan stops at the image bottom */
.bf-viewport {
  container-type: size;
}

.bf-pan {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: auto;
  min-height: 100%;
  object-fit: cover;
  object-position: top;
  transform-origin: 50% 0;
  animation: bf-scroll 22s ease-in-out infinite alternate both;
  animation-play-state: paused;
}

.bf-pan--play {
  animation-play-state: running;
}

@keyframes bf-scroll {
  0%,
  10% {
    transform: translate3d(0, 0, 0) scale(1);
  }

  90%,
  100% {
    transform: translate3d(0, calc(-100% + 100cqh), 0) scale(1.05);
  }
}

@media (prefers-reduced-motion: reduce) {
  .bf-pan {
    animation: none;
  }
}
</style>

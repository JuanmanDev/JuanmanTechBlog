<script setup lang="ts">
/**
 * Latest posts as a horizontal rail, right after the hero.
 * Header (title, "read more", arrows) on the left and the particle stage on
 * the right on desktop; the stage sits on top, smaller, on phones.
 * The rail itself is full-bleed: the first card lines up with the page
 * container and the rest bleed off the right edge. Native scroll-snap track:
 * swipe on touch, drag with a mouse, arrow keys, prev/next by page, edge
 * fades and a position indicator.
 */
import { useSnapCarousel } from '~/composables/useSnapCarousel'
import { vReveal } from '~/composables/useMotionDirectives'

interface BlogPost {
  path: string
  title: string
  image?: string
  short?: string
  updated?: string
  meta?: Record<string, unknown>
}

const props = defineProps<{
  posts: BlogPost[]
  /** localised /blog index */
  allPostsTo: string
}>()

const emit = defineEmits<{
  (e: 'open', event: MouseEvent, path: string): void
}>()

const { t, locale } = useI18n()
const headingId = useId()
const trackId = useId()

const root = ref<HTMLElement | null>(null)
const track = ref<HTMLElement | null>(null)
const {
  firstVisible, lastVisible, canPrev, canNext, progress, visibleRatio, dragging,
  next, prev, onKeydown, onPointerdown, onClickCapture,
} = useSnapCarousel(track, { root, step: 'page', slideSelector: '[data-slide]' })

// ---------- dates (deterministic: same text on the server and the client) ----------
const MONTHS = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'],
}
function postDate(p: BlogPost) {
  // `created` is free frontmatter (lives in meta); `updated` is a column
  const raw = p.meta?.created ?? p.updated
  const s = raw instanceof Date ? raw.toISOString() : typeof raw === 'string' ? raw : ''
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!m) return null
  const months = locale.value === 'es' ? MONTHS.es : MONTHS.en
  return { iso: `${m[1]}-${m[2]}-${m[3]}`, label: `${Number(m[3])} ${months[Number(m[2]) - 1] ?? ''} ${m[1]}` }
}

// ---------- generated cover for posts without an image ----------
const PALETTES: [string, string][] = [
  ['#4338ca', '#7c3aed'],
  ['#0369a1', '#4338ca'],
  ['#047857', '#0e7490'],
  ['#be123c', '#9a3412'],
  ['#1e293b', '#4f46e5'],
  ['#7e22ce', '#be185d'],
]
function hash(s: string) {
  let h = 7
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}
function heptagon(r: number, cx = 50, cy = 50) {
  return Array.from({ length: 7 }, (_, k) => {
    const a = -Math.PI / 2 + (k * 2 * Math.PI) / 7
    return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`
  }).join(' ')
}
const HEPT = { outer: heptagon(46), mid: heptagon(33), inner: heptagon(20) }
function cover(path: string) {
  const h = hash(path)
  const [a, b] = PALETTES[h % PALETTES.length]!
  return {
    style: { backgroundImage: `linear-gradient(135deg, ${a}, ${b})` },
    rotate: `rotate(${(h % 51) - 25} 50 50)`,
  }
}

const cards = computed(() => props.posts.map(p => ({ ...p, date: postDate(p), cover: p.image ? null : cover(p.path) })))

// ---------- position ----------
const position = computed(() => {
  const total = props.posts.length
  const from = firstVisible.value + 1
  const to = Math.max(from, lastVisible.value + 1)
  return from === to
    ? t('home.carousel.slideOf', { n: from, m: total })
    : t('home.blog.position', { from, to, total })
})
const thumbStyle = computed(() => {
  const w = Math.max(0.08, visibleRatio.value)
  return {
    width: `${(w * 100).toFixed(2)}%`,
    transform: `translateX(${(progress.value * (1 / w - 1) * 100).toFixed(2)}%)`,
  }
})
function onPrev() {
  if (canPrev.value) prev()
}
function onNext() {
  if (canNext.value) next()
}

const ctrlBtn = 'inline-flex h-11 w-11 flex-none items-center justify-center rounded-full bg-white/80 text-neutral-700 ring-1 ring-neutral-300 backdrop-blur transition-colors hover:bg-white hover:text-neutral-900 aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:hover:bg-white/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:bg-neutral-900/70 dark:text-neutral-200 dark:ring-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-white dark:aria-disabled:hover:bg-neutral-900/70 dark:focus-visible:outline-white'
</script>

<template>
  <section data-scene="blog" class="relative py-14 sm:py-20" :aria-labelledby="headingId">
    <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div class="grid grid-cols-1 items-center gap-4 lg:grid-cols-12 lg:gap-10">
        <!-- stage: the particles open a book here -->
        <div
          data-scene-anchor
          aria-hidden="true"
          class="mx-auto aspect-square w-[min(52vw,13rem)] lg:order-2 lg:col-span-5 lg:w-full lg:max-w-[21rem]"
        />
        <header class="min-w-0 lg:order-1 lg:col-span-7">
          <h2 :id="headingId" class="font-display text-3xl font-semibold tracking-tight text-neutral-900 dark:text-white sm:text-4xl">
            {{ t('home.blog.title') }}
          </h2>
          <p class="mt-3 max-w-xl text-pretty text-neutral-600 dark:text-neutral-300">
            {{ t('home.blog.subtitle') }}
          </p>
          <div class="mt-6 flex flex-wrap items-center gap-3">
            <a
              :href="allPostsTo"
              class="inline-flex min-h-11 items-center gap-2 rounded-full bg-neutral-900 px-5 text-sm font-semibold text-white shadow-md transition-colors hover:bg-neutral-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200 dark:focus-visible:outline-white"
              @click="emit('open', $event, allPostsTo)"
            >
              {{ t('home.blog.readMore') }}
              <UIcon name="i-heroicons-arrow-right-20-solid" class="h-4 w-4" aria-hidden="true" />
            </a>
            <div class="ml-auto flex items-center gap-2">
              <button
                type="button"
                :class="ctrlBtn"
                :aria-label="t('home.blog.prev')"
                :aria-controls="trackId"
                :aria-disabled="!canPrev"
                @click="onPrev"
              >
                <UIcon name="i-heroicons-chevron-left" class="h-5 w-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                :class="ctrlBtn"
                :aria-label="t('home.blog.next')"
                :aria-controls="trackId"
                :aria-disabled="!canNext"
                @click="onNext"
              >
                <UIcon name="i-heroicons-chevron-right" class="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>
      </div>
    </div>

    <!-- full-bleed rail: starts at the container edge, bleeds off the right -->
    <div
      ref="root"
      role="region"
      aria-roledescription="carousel"
      :aria-label="t('home.blog.carouselLabel')"
      class="mt-6 sm:mt-8"
      @keydown="onKeydown"
    >
      <div
        :id="trackId"
        ref="track"
        class="br-track relative flex snap-x snap-mandatory gap-4 overflow-x-auto overflow-y-hidden overscroll-x-contain pb-5 pt-2 sm:gap-5 rounded-3xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-neutral-400/70 dark:focus-visible:outline-neutral-500/70"
        :class="dragging ? 'cursor-grabbing select-none' : 'pointer-fine:cursor-grab'"
        :data-prev="canPrev"
        :data-next="canNext"
        @pointerdown="onPointerdown"
        @click.capture="onClickCapture"
        @dragstart.prevent
      >
        <div
          v-for="(post, i) in cards"
          :key="post.path"
          data-slide
          role="group"
          aria-roledescription="slide"
          :aria-label="t('home.carousel.slideOf', { n: i + 1, m: cards.length })"
          class="w-[min(82vw,21rem)] flex-none snap-start sm:w-[21rem] xl:w-[22rem] 2xl:w-[24rem]"
        >
          <div v-reveal="{ delay: Math.min(i, 3) * 90, distance: 18 }" class="h-full">
            <a
              :href="post.path"
              draggable="false"
              class="group/card flex h-full flex-col overflow-hidden rounded-2xl bg-white/90 shadow-sm ring-1 ring-neutral-200/80 transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:bg-neutral-900/85 dark:ring-neutral-700/60 dark:focus-visible:outline-white"
              @click="emit('open', $event, post.path)"
            >
              <div class="relative aspect-[16/9] overflow-hidden bg-neutral-100 dark:bg-neutral-800">
                <img
                  v-if="post.image"
                  :src="post.image"
                  alt=""
                  width="640"
                  height="360"
                  loading="lazy"
                  decoding="async"
                  draggable="false"
                  class="h-full w-full object-cover transition-transform duration-700 ease-out group-hover/card:scale-105 motion-reduce:transition-none motion-reduce:group-hover/card:scale-100"
                >
                <!-- generated cover: gradient, heptagon motif and the title -->
                <div v-else-if="post.cover" class="absolute inset-0" :style="post.cover.style" aria-hidden="true">
                  <svg
                    viewBox="0 0 100 100"
                    class="absolute -bottom-[38%] -right-[14%] h-[150%] text-white transition-transform duration-700 ease-out group-hover/card:rotate-6 motion-reduce:transition-none motion-reduce:group-hover/card:rotate-0"
                    fill="none"
                    stroke="currentColor"
                  >
                    <g :transform="post.cover.rotate">
                      <polygon :points="HEPT.outer" stroke-width="1" opacity="0.35" />
                      <polygon :points="HEPT.mid" stroke-width="1.4" opacity="0.5" />
                      <polygon :points="HEPT.inner" fill="currentColor" stroke="none" opacity="0.18" />
                    </g>
                  </svg>
                  <div class="absolute inset-0 bg-gradient-to-t from-black/45 via-black/10 to-transparent" />
                  <p class="absolute inset-x-4 bottom-3.5 line-clamp-3 font-display text-base font-semibold leading-snug text-white sm:text-lg">
                    {{ post.title }}
                  </p>
                </div>
              </div>
              <div class="flex flex-1 flex-col p-4 sm:p-5">
                <time v-if="post.date" :datetime="post.date.iso" class="text-xs font-medium text-neutral-500 dark:text-neutral-400">
                  {{ post.date.label }}
                </time>
                <h3 class="mt-1.5 line-clamp-2 text-base font-semibold leading-snug text-neutral-900 dark:text-white">
                  {{ post.title }}
                </h3>
                <p v-if="post.short" class="mt-2 line-clamp-3 text-sm text-neutral-600 dark:text-neutral-400">
                  {{ post.short }}
                </p>
              </div>
            </a>
          </div>
        </div>
        <!-- end spacer: breathing room after the last card -->
        <div class="br-end flex-none" aria-hidden="true" />
      </div>

      <!-- position -->
      <div class="mx-auto mt-1 flex max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
        <div class="relative h-1 flex-1 overflow-hidden rounded-full bg-neutral-200/80 dark:bg-neutral-800" aria-hidden="true">
          <div class="absolute inset-y-0 left-0 rounded-full bg-neutral-900 transition-[width,transform] duration-200 ease-out motion-reduce:transition-none dark:bg-white" :style="thumbStyle" />
        </div>
        <p class="shrink-0 text-sm tabular-nums text-neutral-500 dark:text-neutral-400">
          {{ position }}
        </p>
      </div>
    </div>
  </section>
</template>

<style scoped>
.br-track {
  /* first card on the page container's left edge (max-w-7xl + its gutter) */
  --gutter: 1rem;
  --rail-start: max(var(--gutter), calc((100% - 80rem) / 2 + var(--gutter)));
  --fade-l: 0px;
  --fade-r: 0px;

  padding-inline-start: var(--rail-start);
  scroll-padding-inline-start: var(--rail-start);
  scrollbar-width: none;
  -webkit-mask-image: linear-gradient(to right, transparent 0, #000 var(--fade-l), #000 calc(100% - var(--fade-r)), transparent 100%);
  mask-image: linear-gradient(to right, transparent 0, #000 var(--fade-l), #000 calc(100% - var(--fade-r)), transparent 100%);
}

/* soft edges only where there is more to scroll */
.br-track[data-prev='true'] {
  --fade-l: max(2.5rem, var(--rail-start));
}

.br-track[data-next='true'] {
  --fade-r: 3rem;
}

.br-end {
  width: max(1px, calc(var(--gutter) - 1rem));
}

@media (min-width: 640px) {
  .br-track {
    --gutter: 1.5rem;
  }
}

@media (min-width: 1024px) {
  .br-track {
    --gutter: 2rem;
  }
}

.br-track::-webkit-scrollbar {
  display: none;
}
</style>

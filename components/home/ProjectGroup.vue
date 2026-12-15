<script setup lang="ts">
/**
 * One project = one chapter of the vertical scroll.
 *
 * A header (number / total, logo, title) and, below it, a full-bleed native
 * horizontal scroller with the project's panels: overview, live captures (or
 * the clone command for repo-only projects), highlights + stack, related.
 *
 * Desktop: the particle stage (`data-scene-anchor`) sits on the left, over
 * the start of the scroller. Panels start after a wide spacer; when they
 * scroll left they dissolve behind the particles (a CSS mask) and recede a
 * little (scale, rAF on the scroller's scroll). Phones and tablets: the stage
 * sits on top and the scroller starts at the normal gutter, no mask.
 *
 * The scroller is native (trackpad, shift+wheel, swipe) and never touches the
 * vertical page scroll; mouse drag, arrows, dots and arrow keys come from
 * useSnapCarousel.
 */
import BrowserFrame from '~/components/projects/BrowserFrame.vue'
import { useSnapCarousel } from '~/composables/useSnapCarousel'
import { vReveal, vTilt } from '~/composables/useMotionDirectives'
import { INFRA, type ProjectDetail } from '~/data/projectDetails'
import { readableTextOn } from '~/utils/contrast'

interface ChapterProject {
  id: string
  title: string
  subtitle: string
  description: string
  path: string
  repo?: string
  image?: string
  year?: number
  /** live URLs to capture (main page first) */
  screenshots: string[]
  /** false for repo-only projects (nothing running to capture) */
  live: boolean
  slug: string
  tags: string[]
  /** hex without # */
  color: string
}

interface RelatedPost {
  path: string
  title: string
  image?: string
}

type PanelKind = 'overview' | 'shot' | 'terminal' | 'details' | 'related'
interface Panel {
  key: string
  kind: PanelKind
  label: string
  url?: string
  primary?: boolean
}

const props = defineProps<{
  project: ChapterProject
  detail?: ProjectDetail
  posts?: RelatedPost[]
  /** screenshot proxy, e.g. /api/screenshot */
  endpoint: string
  /** 1-based position and total, for the chapter number */
  number: number
  total: number
}>()

const { t, locale } = useI18n()
const loc = computed<'en' | 'es'>(() => (locale.value === 'es' ? 'es' : 'en'))
const titleId = useId()

const root = ref<HTMLElement | null>(null)
const track = ref<HTMLElement | null>(null)
const {
  index, canPrev, canNext, progress, visibleRatio, dragging, inView, near, reducedMotion,
  goTo, next, prev, onKeydown, onPointerdown, onClickCapture,
} = useSnapCarousel(track, { root, slideSelector: '[data-panel]' })

const color = computed(() => `#${props.project.color}`)
const onColor = computed(() => readableTextOn(props.project.color))
const logo = computed(() => props.detail?.logo)
const pad = (n: number) => String(n).padStart(2, '0')

// ---------- panels ----------
function pageLabel(url: string, hostOnly = false) {
  try {
    const u = new URL(url)
    const host = u.host.replace(/^www\./, '')
    return hostOnly ? host : host + decodeURI(u.pathname.replace(/\/$/, ''))
  }
  catch {
    return url
  }
}

/** captures that could not be shown at all */
const failed = ref<string[]>([])

const panels = computed<Panel[]>(() => {
  const p = props.project
  const list: Panel[] = [{ key: 'overview', kind: 'overview', label: t('home.projects.slides.overview') }]
  if (p.live) {
    p.screenshots.forEach((url, i) => {
      const key = `shot-${i}`
      if (!failed.value.includes(key)) list.push({ key, kind: 'shot', label: pageLabel(url, i === 0), url, primary: i === 0 })
    })
  }
  else {
    list.push({ key: 'terminal', kind: 'terminal', label: t('home.projects.slides.code') })
  }
  if (props.detail) list.push({ key: 'details', kind: 'details', label: t('home.projects.slides.details') })
  if (props.posts?.length || p.repo) list.push({ key: 'related', kind: 'related', label: t('home.projects.slides.related') })
  return list
})

const SIZE: Record<PanelKind, 'sm' | 'md' | 'lg'> = { overview: 'md', shot: 'lg', terminal: 'md', details: 'lg', related: 'sm' }

/** panels in view right of the stage: the current one and the next */
const isShown = (i: number) => inView.value && i >= index.value && i <= index.value + 1

// ---------- captures: load only when close ----------
const armed = ref<Record<string, boolean>>({})
watchEffect(() => {
  if (!near.value) return
  for (let k = index.value - 1; k <= index.value + 2; k++) {
    const s = panels.value[k]
    if (s?.kind === 'shot' && !armed.value[s.key]) armed.value[s.key] = true
  }
})
const shotSrc = (url: string) => `${props.endpoint}?url=${encodeURIComponent(url)}`

const shotErrors: Record<string, number> = {}
function onShotError(s: Panel) {
  const n = (shotErrors[s.key] ?? 0) + 1
  shotErrors[s.key] = n
  // the main capture falls back to the static image (BrowserFrame); extra
  // pages have no image of their own, so they simply leave the row
  if (s.primary && props.project.image && n < 2) return
  const currentKey = panels.value[index.value]?.key
  failed.value.push(s.key)
  if (!currentKey || currentKey === s.key) return
  // keep the panel the visitor is looking at in place
  nextTick(() => {
    const i = panels.value.findIndex(x => x.key === currentKey)
    if (i >= 0) goTo(i, false)
  })
}

// ---------- a11y: announce panel changes ----------
const liveText = ref('')
watch(index, (i) => {
  const s = panels.value[i]
  if (s) liveText.value = `${t('home.carousel.slideOf', { n: i + 1, m: panels.value.length })}: ${s.label}`
})

function onPrev() {
  if (canPrev.value) prev()
}
function onNext() {
  if (canNext.value) next()
}

const thumbStyle = computed(() => {
  const w = Math.max(0.12, visibleRatio.value)
  return {
    width: `${(w * 100).toFixed(2)}%`,
    transform: `translateX(${(progress.value * (1 / w - 1) * 100).toFixed(2)}%)`,
  }
})

// ---------- depth: panels recede as they slide under the particles (desktop) ----------
const DEPTH_MQ = '(min-width: 1024px)'
let mq: MediaQueryList | null = null
let zone = 0
let depthRaf = 0
let ro: ResizeObserver | null = null
const panelEls = () => (track.value ? Array.from(track.value.querySelectorAll<HTMLElement>(':scope > [data-panel]')) : [])
const depthOn = () => !!mq?.matches && !reducedMotion.value

function depth() {
  depthRaf = 0
  const el = track.value
  if (!el) return
  const on = depthOn()
  for (const p of panelEls()) {
    if (!on) {
      p.style.transform = ''
      continue
    }
    const left = p.offsetLeft - el.scrollLeft
    const k = Math.min(1, Math.max(0, (zone - left) / (p.offsetWidth || 1)))
    p.style.transform = k > 0.001 ? `scale(${(1 - 0.08 * k).toFixed(4)})` : ''
  }
}
const queueDepth = () => {
  if (!depthRaf) depthRaf = requestAnimationFrame(depth)
}
/** where panels start at rest (after the spacer): left of it is "behind" the stage */
function measureZone() {
  zone = panelEls()[0]?.offsetLeft ?? 0
  queueDepth()
}

onMounted(() => {
  const el = track.value
  if (!el) return
  mq = window.matchMedia(DEPTH_MQ)
  mq.addEventListener('change', measureZone)
  el.addEventListener('scroll', queueDepth, { passive: true })
  ro = new ResizeObserver(measureZone)
  ro.observe(el)
  measureZone()
})

onBeforeUnmount(() => {
  mq?.removeEventListener('change', measureZone)
  track.value?.removeEventListener('scroll', queueDepth)
  ro?.disconnect()
  if (depthRaf) cancelAnimationFrame(depthRaf)
})

const sheen = {
  background: 'radial-gradient(circle at var(--tilt-gx, 50%) var(--tilt-gy, 0%), rgb(255 255 255 / 0.22), transparent 55%)',
  opacity: 'var(--tilt-glare, 0)',
}
const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-neutral-900 dark:focus-visible:outline-white'
const ctrlBtn = `inline-flex h-11 w-11 flex-none items-center justify-center rounded-full bg-white/80 text-neutral-700 ring-1 ring-neutral-300 backdrop-blur transition-colors hover:bg-white hover:text-neutral-900 aria-disabled:cursor-not-allowed aria-disabled:opacity-40 aria-disabled:hover:bg-white/80 dark:bg-neutral-900/70 dark:text-neutral-200 dark:ring-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-white dark:aria-disabled:hover:bg-neutral-900/70 ${focusRing}`
const chip = 'rounded-full bg-neutral-50 px-2.5 py-0.5 text-xs text-neutral-600 ring-1 ring-neutral-300/70 dark:bg-neutral-800/60 dark:text-neutral-300 dark:ring-neutral-700/70'
const rowLink = `group/rel flex min-h-14 items-center gap-3 rounded-xl bg-white/60 p-2 pr-3 ring-1 ring-neutral-200 transition-colors hover:bg-white dark:bg-neutral-800/40 dark:ring-neutral-700 dark:hover:bg-neutral-800 ${focusRing}`
const repoName = computed(() => props.project.repo?.replace(/^https:\/\/github\.com\//, '') ?? '')
</script>

<template>
  <section
    ref="root"
    class="pg relative py-8 sm:py-8 lg:flex lg:min-h-[72svh] lg:flex-col lg:justify-center lg:py-6 xl:min-h-0 xl:py-4"
    data-scene="project"
    :data-scene-id="project.id"
    :aria-labelledby="titleId"
    :style="{ '--pc': color }"
  >
    <!-- chapter header -->
    <header class="pg-head mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 sm:px-6 lg:px-8 xl:mx-0 xl:max-w-none xl:px-5 2xl:px-4">
      <p class="flex flex-none items-baseline gap-1.5 tabular-nums">
        <span class="pg-num font-display text-4xl font-semibold leading-none sm:text-5xl" aria-hidden="true">{{ pad(number) }}</span>
        <span class="text-sm text-neutral-400 dark:text-neutral-500" aria-hidden="true">/ {{ pad(total) }}</span>
        <span class="sr-only">{{ t('home.projects.position', { n: number, m: total }) }}</span>
      </p>
      <span
        v-if="logo"
        class="flex h-11 w-11 flex-none items-center justify-center overflow-hidden rounded-xl shadow-md ring-1 ring-black/5 dark:ring-white/10 sm:h-12 sm:w-12"
        :class="logo.tile ? 'bg-white p-1.5' : ''"
      >
        <img :src="logo.src" width="48" height="48" alt="" class="h-full w-full object-contain" draggable="false">
      </span>
      <div class="min-w-0">
        <h3 :id="titleId" class="truncate text-2xl font-bold tracking-tight text-neutral-900 dark:text-white sm:text-3xl">
          {{ project.title }}
        </h3>
        <p class="text-sm text-neutral-500 dark:text-neutral-400">
          <template v-if="project.year">{{ project.year }} · </template>{{ project.live ? t('home.projects.liveSite') : t('home.projects.openSource') }}
        </p>
      </div>
      <!-- desktop: the page (or GitHub, when that is the page) sits with the title, on the left -->
      <div class="hidden items-center gap-2 lg:flex">
        <a
          :href="project.path"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-semibold shadow-md transition-[filter] hover:brightness-110"
          :class="focusRing"
          :style="{ backgroundColor: color, color: onColor }"
        >
          {{ project.live ? t('home.projects.visit') : t('home.projects.source') }}
          <UIcon :name="project.live ? 'i-heroicons-arrow-top-right-on-square' : 'i-simple-icons-github'" class="h-4 w-4" aria-hidden="true" />
          <span class="sr-only">{{ t('home.projects.newTab') }}</span>
        </a>
        <a
          v-if="project.live && project.repo"
          :href="project.repo"
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex min-h-11 items-center gap-1.5 rounded-full px-4 text-sm font-medium text-neutral-700 ring-1 ring-neutral-300 transition-colors hover:bg-neutral-100 dark:text-neutral-200 dark:ring-neutral-600 dark:hover:bg-neutral-800"
          :class="focusRing"
        >
          {{ t('home.projects.source') }}
          <UIcon name="i-simple-icons-github" class="h-4 w-4" aria-hidden="true" />
          <span class="sr-only">{{ t('home.projects.newTab') }}</span>
        </a>
      </div>
    </header>

    <div class="pg-stagewrap relative mt-4 lg:mt-6">
      <!-- stage: the particles build this project's logo here -->
      <div data-scene-anchor aria-hidden="true" class="pg-stage pointer-events-none mx-auto mb-3 h-[30svh] min-h-40 w-full max-w-[34rem]" />

      <!-- panels: full-bleed native scroller -->
      <div
        ref="track"
        v-reveal="{ distance: 24 }"
        class="pg-track h-scroll relative flex snap-x snap-proximity overflow-x-auto overflow-y-hidden overscroll-x-contain pb-4 pt-1 rounded-3xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-neutral-400/70 dark:focus-visible:outline-neutral-500/70"
        :data-more-start="canPrev"
        :data-more-end="canNext"
        :class="dragging ? 'cursor-grabbing select-none' : 'pointer-fine:cursor-grab'"
        role="region"
        aria-roledescription="carousel"
        :aria-label="t('home.carousel.label', { title: project.title })"
        @keydown="onKeydown"
        @pointerdown="onPointerdown"
        @click.capture="onClickCapture"
        @dragstart.prevent
      >
        <div class="pg-spacer flex-none" aria-hidden="true" />
        <article
          v-for="(s, i) in panels"
          :key="s.key"
          data-panel
          :data-size="SIZE[s.kind]"
          role="group"
          aria-roledescription="slide"
          :aria-label="t('home.carousel.slideOf', { n: i + 1, m: panels.length })"
          class="pg-panel flex w-[84vw] max-w-[30rem] flex-none snap-start flex-col rounded-3xl bg-white/80 p-5 shadow-lg shadow-neutral-900/5 ring-1 ring-neutral-200/80 backdrop-blur dark:bg-neutral-900/75 dark:shadow-black/30 dark:ring-neutral-700/60 sm:w-[60vw] sm:p-6 md:w-[26rem]"
        >
          <!-- content centres in the card, so equal-height cards never look empty -->
          <div class="flex flex-1 flex-col justify-start lg:justify-center">
            <!-- overview -->
            <template v-if="s.kind === 'overview'">
              <p class="text-lg font-semibold leading-snug text-neutral-900 dark:text-white">
                {{ project.subtitle }}
              </p>
              <p class="mt-3 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
                {{ project.description }}
              </p>
              <ul class="mt-5 flex flex-wrap gap-1.5" :aria-label="t('home.projects.builtWith')">
                <li v-for="tag in project.tags.slice(0, 5)" :key="tag" :class="chip">
                  {{ tag }}
                </li>
              </ul>
              <div class="flex flex-wrap gap-3 pt-5 lg:hidden">
                <a
                  :href="project.path"
                  target="_blank"
                  rel="noopener noreferrer"
                  draggable="false"
                  class="inline-flex min-h-11 items-center gap-1.5 rounded-full px-5 text-sm font-semibold shadow-md transition-[filter] hover:brightness-110"
                  :class="focusRing"
                  :style="{ backgroundColor: color, color: onColor }"
                >
                  {{ project.live ? t('home.projects.visit') : t('home.projects.source') }}
                  <UIcon :name="project.live ? 'i-heroicons-arrow-top-right-on-square' : 'i-simple-icons-github'" class="h-4 w-4" aria-hidden="true" />
                  <span class="sr-only">{{ t('home.projects.newTab') }}</span>
                </a>
                <a
                  v-if="project.live && project.repo"
                  :href="project.repo"
                  target="_blank"
                  rel="noopener noreferrer"
                  draggable="false"
                  class="inline-flex min-h-11 items-center gap-1.5 rounded-full px-5 text-sm font-medium text-neutral-700 ring-1 ring-neutral-300 transition-colors hover:bg-neutral-100 dark:text-neutral-200 dark:ring-neutral-600 dark:hover:bg-neutral-800"
                  :class="focusRing"
                >
                  {{ t('home.projects.source') }}
                  <UIcon name="i-simple-icons-github" class="h-4 w-4" aria-hidden="true" />
                  <span class="sr-only">{{ t('home.projects.newTab') }}</span>
                </a>
              </div>
            </template>

            <!-- live capture -->
            <template v-else-if="s.kind === 'shot' && s.url">
              <h4 class="flex items-center gap-2 text-lg font-semibold text-neutral-900 dark:text-white">
                <span class="relative flex h-2 w-2" aria-hidden="true">
                  <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-60 motion-reduce:animate-none" />
                  <span class="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
                </span>
                {{ t('home.projects.slides.live') }}
              </h4>
              <div v-tilt class="relative mt-3 rounded-xl">
                <BrowserFrame
                  :url="s.url"
                  :title="project.title"
                  :screenshot-url="armed[s.key] ? shotSrc(s.url) : undefined"
                  :fallback-image="armed[s.key] && s.primary ? project.image : undefined"
                  :alt="`${project.title}: ${s.label}`"
                  pan
                  :playing="isShown(i)"
                  @error="onShotError(s)"
                />
                <span aria-hidden="true" class="pointer-events-none absolute inset-0 rounded-xl transition-opacity duration-300" :style="sheen" />
              </div>
              <a
                :href="s.url"
                target="_blank"
                rel="noopener noreferrer"
                draggable="false"
                class="mt-2 inline-flex min-h-11 max-w-full items-center gap-1.5 self-start rounded-md text-sm font-medium text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white"
                :class="focusRing"
              >
                <span class="truncate">{{ t('home.projects.openPage', { page: s.label }) }}</span>
                <UIcon name="i-heroicons-arrow-top-right-on-square" class="h-4 w-4 flex-none" aria-hidden="true" />
                <span class="sr-only">{{ t('home.projects.newTab') }}</span>
              </a>
            </template>

            <!-- repo-only: the clone command instead of a capture -->
            <template v-else-if="s.kind === 'terminal'">
              <h4 class="text-lg font-semibold text-neutral-900 dark:text-white">
                {{ t('home.projects.slides.code') }}
              </h4>
              <a
                :href="project.path"
                target="_blank"
                rel="noopener noreferrer"
                draggable="false"
                class="pg-term mt-3 block overflow-hidden rounded-xl bg-neutral-950 shadow-lg shadow-neutral-900/10 ring-1 ring-neutral-800 transition-shadow hover:ring-neutral-600 dark:shadow-black/40"
                :class="[focusRing, isShown(i) ? 'is-active' : '']"
              >
                <span class="flex items-center gap-2 border-b border-neutral-800 bg-neutral-900 px-3 py-2">
                  <UIcon name="i-simple-icons-github" class="h-4 w-4 text-neutral-300" aria-hidden="true" />
                  <span class="truncate font-mono text-xs text-neutral-400">JuanmanDev / {{ project.slug }}</span>
                </span>
                <span class="block space-y-2 px-5 py-6 font-mono text-[13px] leading-relaxed sm:text-sm">
                  <span class="pg-term-line block text-neutral-500" style="--d: 0"># {{ project.subtitle }}</span>
                  <span class="pg-term-line block break-all text-neutral-200" style="--d: 1"><span :style="{ color }">$</span> git clone {{ project.path }}</span>
                  <span class="pg-term-line block text-neutral-200" style="--d: 2"><span :style="{ color }">$</span> cd {{ project.slug }}</span>
                  <span class="pg-term-line block text-neutral-200" style="--d: 3"><span :style="{ color }">$</span> <span class="pg-caret" aria-hidden="true" /></span>
                </span>
                <span class="sr-only">{{ t('home.projects.newTab') }}</span>
              </a>
            </template>

            <!-- highlights + stack & infra -->
            <template v-else-if="s.kind === 'details' && detail">
              <h4 class="text-lg font-semibold text-neutral-900 dark:text-white">
                {{ t('home.projects.whatYouCanDo') }}
              </h4>
              <p class="mt-2.5 border-l-4 pl-3 text-[15px] font-medium leading-snug text-neutral-800 dark:text-neutral-100" :style="{ borderColor: color }">
                {{ detail.feature[loc] }}
              </p>
              <ul class="mt-3.5 space-y-2">
                <li
                  v-for="h in detail.highlights[loc]"
                  :key="h"
                  class="flex gap-2.5 text-sm leading-snug text-neutral-700 dark:text-neutral-300"
                >
                  <span class="mt-px flex h-5 w-5 flex-none items-center justify-center rounded-full" :style="{ backgroundColor: color, color: onColor }" aria-hidden="true">
                    <UIcon name="i-heroicons-check" class="h-3.5 w-3.5" />
                  </span>
                  <span>{{ h }}</span>
                </li>
              </ul>
              <h5 class="mt-5 border-t border-neutral-200/80 pt-4 text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:border-neutral-700/70 dark:text-neutral-400">
                {{ t('home.projects.slides.stack') }}
              </h5>
              <dl class="mt-2.5 grid gap-2.5 text-sm">
                <div v-if="detail.runsOn.length" class="flex flex-wrap items-center gap-1.5">
                  <dt class="sr-only">
                    {{ t('home.projects.runsOn') }}
                  </dt>
                  <dd
                    v-for="id in detail.runsOn"
                    :key="id"
                    class="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 font-medium text-neutral-800 shadow-sm ring-1 ring-neutral-200 dark:bg-neutral-800 dark:text-neutral-100 dark:ring-neutral-700"
                  >
                    <UIcon :name="INFRA[id].icon" class="h-4 w-4" aria-hidden="true" />
                    {{ INFRA[id].label }}
                  </dd>
                </div>
                <div class="flex flex-wrap gap-1.5">
                  <dt class="sr-only">
                    {{ t('home.projects.builtWith') }}
                  </dt>
                  <dd v-for="tag in project.tags" :key="tag" :class="chip">
                    {{ tag }}
                  </dd>
                  <dd
                    v-for="svc in detail.services"
                    :key="svc"
                    class="rounded-full px-2.5 py-0.5 text-xs font-medium text-neutral-800 dark:text-neutral-100"
                    :style="{ backgroundColor: `${color}1f`, boxShadow: `inset 0 0 0 1px ${color}66` }"
                  >
                    {{ svc }}
                  </dd>
                </div>
              </dl>
            </template>

            <!-- related posts + source -->
            <template v-else-if="s.kind === 'related'">
              <h4 class="text-lg font-semibold text-neutral-900 dark:text-white">
                {{ t('home.projects.slides.related') }}
              </h4>
              <ul class="mt-4 grid gap-2.5">
                <li v-for="post in posts" :key="post.path">
                  <NuxtLink :to="post.path" draggable="false" :class="rowLink">
                    <img
                      v-if="post.image"
                      :src="post.image"
                      alt=""
                      width="64"
                      height="40"
                      loading="lazy"
                      decoding="async"
                      draggable="false"
                      class="h-10 w-16 flex-none rounded-md object-cover"
                    >
                    <span v-else class="flex h-10 w-16 flex-none items-center justify-center rounded-md" :style="{ backgroundColor: color, color: onColor }" aria-hidden="true">
                      <UIcon name="i-heroicons-book-open" class="h-5 w-5" />
                    </span>
                    <span class="min-w-0 flex-1">
                      <span class="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">{{ t('home.projects.fromBlog') }}</span>
                      <span class="line-clamp-2 text-sm font-medium text-neutral-900 dark:text-white">{{ post.title }}</span>
                    </span>
                    <UIcon name="i-heroicons-arrow-right" class="h-4 w-4 flex-none text-neutral-400 transition-transform group-hover/rel:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
                  </NuxtLink>
                </li>
                <li v-if="project.repo">
                  <a :href="project.repo" target="_blank" rel="noopener noreferrer" draggable="false" :class="rowLink">
                    <span class="flex h-10 w-16 flex-none items-center justify-center rounded-md bg-neutral-900 text-white dark:bg-white dark:text-neutral-900" aria-hidden="true">
                      <UIcon name="i-simple-icons-github" class="h-5 w-5" />
                    </span>
                    <span class="min-w-0 flex-1">
                      <span class="block text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">{{ t('home.projects.repo') }}</span>
                      <span class="block truncate text-sm font-medium text-neutral-900 dark:text-white">{{ repoName }}</span>
                    </span>
                    <UIcon name="i-heroicons-arrow-top-right-on-square" class="h-4 w-4 flex-none text-neutral-400" aria-hidden="true" />
                    <span class="sr-only">{{ t('home.projects.newTab') }}</span>
                  </a>
                </li>
              </ul>
            </template>
          </div>
        </article>
        <div class="pg-end flex-none" aria-hidden="true" />
      </div>
    </div>

    <!-- controls: dots, current panel, progress, arrows -->
    <div class="pg-controls mx-auto flex w-full max-w-7xl items-center gap-3 px-4 sm:px-6 lg:px-8 xl:mx-0 xl:max-w-none">
      <div class="flex items-center" role="group" :aria-label="t('home.carousel.choose')">
        <button
          v-for="(s, i) in panels"
          :key="s.key"
          type="button"
          class="group/dot flex h-11 w-7 items-center justify-center rounded-full"
          :class="focusRing"
          :aria-label="t('home.carousel.goTo', { n: i + 1, name: s.label })"
          :aria-current="i === index ? 'true' : undefined"
          @click="goTo(i)"
        >
          <span
            class="block h-1.5 rounded-full transition-all duration-300 motion-reduce:transition-none"
            :class="i === index ? 'w-6' : 'w-1.5 bg-neutral-400/70 group-hover/dot:bg-neutral-600 dark:bg-neutral-500/70 dark:group-hover/dot:bg-neutral-300'"
            :style="i === index ? { backgroundColor: color } : undefined"
          />
        </button>
      </div>
      <p class="hidden w-40 truncate text-sm text-neutral-500 dark:text-neutral-400 md:block" aria-hidden="true">
        {{ panels[index]?.label }}
      </p>
      <div class="relative hidden h-0.5 min-w-8 flex-1 overflow-hidden rounded-full bg-neutral-200/80 dark:bg-neutral-800 sm:block" aria-hidden="true">
        <div class="absolute inset-y-0 left-0 rounded-full transition-[width,transform] duration-200 ease-out motion-reduce:transition-none" :style="[thumbStyle, { backgroundColor: color }]" />
      </div>
      <div class="ml-auto flex items-center gap-1.5">
        <button type="button" :class="ctrlBtn" :aria-label="t('home.carousel.prev')" :aria-disabled="!canPrev" @click="onPrev">
          <UIcon name="i-heroicons-chevron-left" class="h-5 w-5" aria-hidden="true" />
        </button>
        <button type="button" :class="ctrlBtn" :aria-label="t('home.carousel.next')" :aria-disabled="!canNext" @click="onNext">
          <UIcon name="i-heroicons-chevron-right" class="h-5 w-5" aria-hidden="true" />
        </button>
      </div>
    </div>
    <p class="sr-only" aria-live="polite">
      {{ liveText }}
    </p>
  </section>
</template>

<style scoped>
/*
 * Geometry. --lead is where the panels start (and snap): the gutter on small
 * screens; on desktop the container edge + the stage + a gap, so at rest the
 * particles are on one side and the panels on the other.
 */
.pg {
  --gutter: 1rem;
  --gap: 1rem;
  --lead: var(--gutter);
}

.pg-track {
  gap: var(--gap);
  scroll-padding-inline: var(--lead) calc(var(--gutter) + 2.75rem);
  scrollbar-width: none;
}

.pg-track::-webkit-scrollbar {
  display: none;
}

.pg-spacer {
  width: max(0px, calc(var(--lead) - var(--gap)));
}

.pg-end {
  width: max(1px, calc(var(--gutter) - var(--gap)));
}

/* big chapter number in the project colour */
.pg-num {
  background-image: linear-gradient(180deg, var(--pc), color-mix(in srgb, var(--pc) 40%, transparent));
  background-clip: text;
  -webkit-background-clip: text;
  color: transparent;
}

@media (min-width: 640px) {
  .pg {
    --gutter: 1.5rem;
  }
}

@media (min-width: 1024px) {
  .pg {
    --gutter: 2rem;
    --gap: 1.5rem;
    /* left edge of the page container (max-w-7xl + gutter) */
    --start: max(var(--gutter), calc((100% - 80rem) / 2 + var(--gutter)));
    --stage: min(36vw, 32rem);
    --lead: calc(var(--start) + var(--stage) + 2rem);
  }

  /* the stage floats over the scroller's start, centred on the panels */
  .pg-stage {
    position: absolute;
    top: 50%;
    left: var(--start);
    width: var(--stage);
    height: var(--stage);
    max-width: none;
    min-height: 0;
    margin: 0;
    transform: translateY(-50%);
  }

  /* cards stay hidden under the particle stage, then fade in at its edge */
  .pg-track {
    --veil-at: calc(var(--start) + var(--stage) * 0.62);
    --veil-size: max(0px, calc(var(--lead) - var(--veil-at)));
  }

  .pg-panel {
    width: 28rem;
    max-width: none;
    padding: 1.75rem;
    transform-origin: 100% 50%;
  }

  .pg-panel[data-size='lg'] {
    width: 32rem;
  }

  .pg-panel[data-size='sm'] {
    width: 26rem;
  }

  /* controls line up with the panels, not with the stage */
  .pg-controls {
    padding-inline-start: var(--lead);
  }
}

/* big screens: stage and cards sit on the edges, so the row shows more.
   A short padding-block keeps chapters from stacking flush. The stage stays
   absolute, so this gap is independent of how tall the particles are. */
@media (min-width: 1280px) {
  .pg {
    --gutter: 1.25rem;
    --gap: 1rem;
    --start: var(--gutter);
    --stage: clamp(13rem, 18vw, 20rem);
    --lead: calc(var(--start) + var(--stage) + 1rem);
    padding-block: 1.75rem;
  }

  .pg-panel {
    width: 26rem;
  }

  .pg-panel[data-size='lg'] {
    width: 30rem;
  }

  .pg-panel[data-size='sm'] {
    width: 22rem;
  }
}

/* very wide: cards start further across, and the particle anchor fills that
   whole left band. The cloud is round and sized by the smaller side of the
   anchor, so the band is square: as tall as it is wide. It is centred on the
   chapter and may spill out of it. The header, cards, and controls keep
   their own height. Percent of the section, not vw, so the scrollbar is not
   counted twice. */
@media (min-width: 1536px) {
  .pg {
    --gutter: 1.5rem;
    --lead: clamp(28rem, 38%, 70rem);
    --stage: calc(var(--lead) - var(--start) - 1.75rem);
    padding-block: 2.25rem;
  }

  /* the anchor hangs off the chapter, not off the card row */
  .pg-stagewrap {
    position: static;
  }

  .pg-stage {
    inset-inline-start: var(--start);
    inset-block-start: 50%;
    inline-size: var(--stage);
    /* --stage holds a percentage, and a percentage resolves against a
       different axis on block-size, so the height would collapse.
       Derive the block size from the used width instead. */
    block-size: auto;
    height: auto;
    aspect-ratio: 1;
    max-inline-size: none;
    max-block-size: none;
    min-block-size: 0;
    min-height: 0;
    margin: 0;
  }

  .pg-head {
    padding-inline-start: var(--lead);
  }
}

/* repo-only terminal: lines type in when the panel is shown */
.pg-caret {
  display: inline-block;
  width: 0.55em;
  height: 1.1em;
  vertical-align: text-bottom;
  background: currentColor;
  animation: pg-caret 1s steps(1) infinite;
}

@keyframes pg-caret {
  50% {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: no-preference) {
  .pg-term .pg-term-line {
    opacity: 0;
  }

  .pg-term.is-active .pg-term-line {
    animation: pg-line 0.4s ease-out both;
    animation-delay: calc(var(--d) * 420ms + 200ms);
  }
}

@keyframes pg-line {
  from {
    opacity: 0;
    transform: translateY(4px);
  }

  to {
    opacity: 1;
    transform: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .pg-caret {
    animation: none;
  }
}
</style>

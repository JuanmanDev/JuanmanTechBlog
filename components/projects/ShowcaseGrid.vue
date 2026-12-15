<script setup lang="ts">
/**
 * Project showcase v2: horizontal snap cards. Each card has a browser
 * mockup whose viewport cycles through that project's live screenshots
 * (main + extras like the Hotelier Tools dashboard), auto-advancing and
 * on hover; falls back to the static local image when live shots fail.
 */
import { projects } from '~/data/projects'
import type { Project } from '~/data/projects'

const { locale } = useI18n()
const loc = computed(() => (locale.value === 'es' ? 'es' : 'en'))

const props = defineProps<{
  limit?: number
  screenshotEndpoint?: string
  /** only projects with a running site (no repo-only cards) */
  liveOnly?: boolean
}>()

const screenshotEndpoint = computed(() => props.screenshotEndpoint ?? '/api/screenshot')

/** Curated showcase: highlights first, newest first */
const showcaseProjects = computed(() => {
  const list = [...projects]
    .filter(p => (p.highlight || p.image) && (!props.liveOnly || isLiveSite(p)))
    .sort((a, b) => (b.year ?? 0) - (a.year ?? 0))
  return props.limit ? list.slice(0, props.limit) : list
})

function isLiveSite(p: Project) {
  return !p.repo || p.path !== p.repo
}

/** All live URLs worth capturing for a project (main page + extras) */
function shotUrls(p: Project): string[] {
  const urls = [p.path, ...(p.screenshots ?? [])]
  return [...new Set(urls)]
}

function shotIdx(p: Project) {
  return `${p.id}-${shotUrls(p).join('|')}`
}

/** per-card state: current screenshot index + error fallback */
const cardState = ref<Record<string, { idx: number, errors: number[] }>>({})

function state(p: Project) {
  const key = shotIdx(p)
  if (!cardState.value[key]) cardState.value[key] = { idx: 0, errors: [] }
  return cardState.value[key]
}

function nextShot(p: Project) {
  const s = state(p)
  const urls = shotUrls(p)
  s.idx = (s.idx + 1) % urls.length
}

function currentUrl(p: Project): string | null {
  const s = state(p)
  const urls = shotUrls(p)
  const url = urls[s.idx]
  if (url && !s.errors.includes(s.idx)) return `${screenshotEndpoint.value}?url=${encodeURIComponent(url)}`
  // find first non-error shot
  for (let i = 0; i < urls.length; i++) {
    if (!s.errors.includes(i)) {
      return `${screenshotEndpoint.value}?url=${encodeURIComponent(urls[i]!)}`
    }
  }
  return null
}

function onImgError(p: Project) {
  const s = state(p)
  if (!s.errors.includes(s.idx)) s.errors.push(s.idx)
}

/** auto-advance carousels every ~5s while visible */
let timer: ReturnType<typeof setInterval> | null = null
onMounted(() => {
  timer = setInterval(() => {
    for (const p of showcaseProjects.value) {
      if (shotUrls(p).length > 1 && !allErrored(p)) nextShot(p)
    }
  }, 5000)
})
onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})

function allErrored(p: Project) {
  const s = state(p)
  return s.errors.length >= shotUrls(p).length
}

const scroller = ref<HTMLElement | null>(null)
const canScrollLeft = ref(false)
const canScrollRight = ref(false)

function updateScrollState() {
  const el = scroller.value
  if (!el) return
  canScrollLeft.value = el.scrollLeft > 8
  canScrollRight.value = el.scrollLeft < el.scrollWidth - el.clientWidth - 8
}

function scrollBy(dir: 1 | -1) {
  const el = scroller.value
  if (!el) return
  el.scrollBy({ left: dir * Math.min(560, el.clientWidth * 0.8), behavior: 'smooth' })
}

onMounted(() => {
  updateScrollState()
})
</script>

<template>
  <div class="relative">
    <!-- controls -->
    <div class="flex items-center justify-end gap-2 mb-4">
      <UButton
        icon="i-heroicons-chevron-left"
        color="neutral"
        variant="outline"
        :disabled="!canScrollLeft"
        aria-label="scroll left"
        @click="scrollBy(-1)"
      />
      <UButton
        icon="i-heroicons-chevron-right"
        color="neutral"
        variant="outline"
        :disabled="!canScrollRight"
        aria-label="scroll right"
        @click="scrollBy(1)"
      />
    </div>

    <div
      ref="scroller"
      class="h-scroll flex gap-6 overflow-x-auto snap-x snap-mandatory pb-6 -mx-4 px-4 xl:gap-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      :data-more-start="canScrollLeft"
      :data-more-end="canScrollRight"
      @scroll.passive="updateScrollState"
    >
      <article
        v-for="project in showcaseProjects"
        :key="project.id"
        class="snap-center flex-shrink-0 w-[85vw] sm:w-[420px] lg:w-[480px] flex flex-col gap-4"
      >
        <!-- live-site card with screenshot carousel -->
        <ProjectsBrowserFrame
          v-if="isLiveSite(project)"
          :url="shotUrls(project)[state(project).idx] ?? project.path"
          :title="project.title"
          :screenshot-url="currentUrl(project) ?? undefined"
          :fallback-image="project.image"
          :alt="`${project.title} screenshot`"
          :show-dots="shotUrls(project).length > 1 && !allErrored(project)"
          @error="onImgError(project)"
        >
          <!-- carousel dots -->
          <template #dots>
            <button
              v-for="(u, di) in shotUrls(project)"
              :key="u"
              class="w-6 h-1.5 rounded-full transition-colors"
              :class="state(project).idx === di ? 'bg-white' : 'bg-white/40 hover:bg-white/70'"
              :aria-label="`screenshot ${di + 1}`"
              @click="state(project).idx = di"
            />
          </template>
        </ProjectsBrowserFrame>

        <!-- repo-only projects: code card -->
        <a
          v-else
          :href="project.path"
          target="_blank"
          rel="noopener noreferrer"
          class="block rounded-xl ring-1 ring-neutral-300/80 dark:ring-neutral-700/80 bg-neutral-100 dark:bg-neutral-900 overflow-hidden shadow-lg shadow-neutral-900/5 dark:shadow-black/40 hover:ring-2 hover:ring-indigo-400 transition-all"
        >
          <div class="flex items-center gap-2 px-3 py-2 bg-neutral-200/80 dark:bg-neutral-800/80 border-b border-neutral-300/70 dark:border-neutral-700/70">
            <UIcon name="i-simple-icons-github" class="w-4 h-4" />
            <span class="text-xs font-mono text-neutral-600 dark:text-neutral-300 truncate">JuanmanDev / {{ project.path.split('/').pop() }}</span>
          </div>
          <div class="aspect-video bg-neutral-950 relative flex items-center justify-center overflow-hidden">
            <span class="absolute top-3 left-3 flex gap-1.5">
              <span class="w-2 h-2 rounded-full bg-neutral-700" />
              <span class="w-2 h-2 rounded-full bg-neutral-700" />
            </span>
            <code class="text-xs sm:text-sm font-mono text-green-400/90 px-6 text-center line-clamp-4">{{ project.description[loc] }}</code>
          </div>
        </a>

        <div class="px-1 flex flex-col gap-2">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-lg font-semibold text-neutral-900 dark:text-white truncate">
              {{ project.title }}
            </h3>
            <span v-if="project.year" class="text-xs text-neutral-500 dark:text-neutral-400 font-mono">{{ project.year }}</span>
          </div>
          <p class="text-sm text-neutral-600 dark:text-neutral-400 line-clamp-2">
            {{ project.subtitle[loc] }}
          </p>
          <div class="flex flex-wrap gap-1.5">
            <span
              v-for="tag in project.tags.slice(0, 4)"
              :key="tag"
              class="text-[11px] px-2 py-0.5 rounded-full ring-1 ring-neutral-300/70 dark:ring-neutral-700/70 text-neutral-600 dark:text-neutral-300"
            >{{ tag }}</span>
          </div>
          <div class="flex gap-3 mt-1">
            <a
              :href="project.path"
              target="_blank"
              rel="noopener noreferrer"
              class="text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 inline-flex items-center gap-1"
            >
              {{ isLiveSite(project) ? $t('home.projects.visit') : $t('home.projects.source') }}
              <UIcon name="i-heroicons-arrow-top-right-on-square" class="w-3.5 h-3.5" />
            </a>
            <a
              v-if="project.repo && isLiveSite(project)"
              :href="project.repo"
              target="_blank"
              rel="noopener noreferrer"
              class="text-sm font-medium text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white inline-flex items-center gap-1"
            >
              {{ $t('home.projects.source') }}
              <UIcon name="i-simple-icons-github" class="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </article>
    </div>
  </div>
</template>

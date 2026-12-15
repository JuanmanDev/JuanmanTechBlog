<script setup lang="ts">
/**
 * Selected work: one chapter of the vertical scroll per project. Each chapter
 * (ProjectGroup) is its own `data-scene="project"` with its own particle stage
 * and a horizontal scroller for the details, captures and related posts.
 */
import { projects } from '~/data/projects'
import { projectDetails } from '~/data/projectDetails'
import { updateImagePosts } from '~/utils/updateImageSources'
import ProjectGroup from '~/components/home/ProjectGroup.vue'

const props = defineProps<{ screenshotEndpoint?: string }>()

const { t, locale } = useI18n()
const localePath = useLocalePath()
const loc = computed(() => (locale.value === 'es' ? 'es' : 'en'))
const endpoint = computed(() => props.screenshotEndpoint ?? '/api/screenshot')

/** curated runway (see the project review: forks and minor tools are left out) */
const ORDER = [
  'hotelier-tools', 'hostal-sol-zamora', 'bus-salamanca-web', 'markshield',
  'aigo-smart', 'fc-smart-home-hacs', 'orca-web', 'opencode-web',
  'bus-salamanca-alexa', '720degiro', 'amule-nuxt',
]

const items = computed(() => ORDER
  .map(id => projects.find(p => p.id === id))
  .filter((p): p is NonNullable<typeof p> => !!p)
  .map(p => ({
    id: p.id,
    title: p.title,
    subtitle: p.subtitle[loc.value] ?? p.subtitle.en ?? '',
    description: p.description[loc.value] ?? p.description.en ?? '',
    path: p.path,
    repo: p.repo,
    image: p.image,
    year: p.year,
    screenshots: [...new Set([p.path, ...(p.screenshots ?? [])])],
    /** repo-only projects have no running site to capture */
    live: !p.repo || p.path !== p.repo,
    slug: p.path.replace(/\/$/, '').split('/').pop() ?? p.id,
    tags: p.tags,
    color: p.color ?? '6366f1',
  })))

// ---------- related blog posts, titled in the current language ----------
interface RelatedPost { path: string, title: string, image?: string }
const postPaths = [...new Set(ORDER.flatMap(id => projectDetails[id]?.posts ?? []))]
const { data: postRows } = await useAsyncData(
  `home-runway-posts-${locale.value}`,
  () => queryCollection('content')
    .select('path', 'title', 'image')
    .where('path', 'IN', postPaths.map(p => localePath(p)))
    .all(),
  { transform: updateImagePosts, default: () => [] },
)
const postsByPath = computed(() => new Map(((postRows.value ?? []) as RelatedPost[]).map(r => [r.path, r])))
const related = computed<Record<string, RelatedPost[]>>(() => Object.fromEntries(ORDER.map(id => [
  id,
  (projectDetails[id]?.posts ?? [])
    .map(p => postsByPath.value.get(localePath(p)))
    .filter((r): r is RelatedPost => !!r),
])))
</script>

<template>
  <div class="relative z-10">
    <header class="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8 xl:max-w-none xl:pt-4">
      <h2 class="font-display text-3xl font-semibold tracking-tight text-neutral-900 dark:text-white sm:text-4xl">
        {{ t('home.projects.title') }}
      </h2>
      <p class="mt-3 max-w-xl text-neutral-500 dark:text-neutral-400">
        {{ t('home.projects.subtitle') }}
      </p>
    </header>

    <ProjectGroup
      v-for="(p, i) in items"
      :key="p.id"
      :project="p"
      :detail="projectDetails[p.id]"
      :posts="related[p.id]"
      :endpoint="endpoint"
      :number="i + 1"
      :total="items.length"
    />
  </div>
</template>

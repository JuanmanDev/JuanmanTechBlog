<script setup lang="ts">
import { updateImagePosts } from '~/utils/updateImageSources'
import { projects, siteConfig, services } from '~/data/projects'
import ProjectRunway from '~/components/home/ProjectRunway.vue'
import BlogRail from '~/components/home/BlogRail.vue'

// three.js lives in its own chunk, loaded after hydration
const HomeScene = defineAsyncComponent(() => import('~/components/home/HomeScene.vue'))

const { locale } = useI18n()
const localePath = useLocalePath()
const loc = computed(() => (locale.value === 'es' ? 'es' : 'en'))

// State for background animation
const isSpinning = ref(false)

/** plain left clicks only: Ctrl/Cmd/Shift/Alt and middle clicks keep the browser's behaviour */
function isPlainLeftClick(event: Event) {
  if (!(event instanceof MouseEvent)) return true
  return event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey
}

const triggerSpin = (event: Event, url?: string, isExternal = false) => {
  if (event.defaultPrevented || !isPlainLeftClick(event)) return
  event.preventDefault()

  isSpinning.value = true

  if (isExternal) {
    setTimeout(() => {
      isSpinning.value = false
      if (url) window.open(url, '_blank')
    }, 500)
  }
  else {
    if (url) {
      setTimeout(() => {
        navigateTo(url)
      }, 200)
    }
    setTimeout(() => {
      isSpinning.value = false
    }, 500)
  }
}

// latest posts of the current language (`created` is free frontmatter, so it lives in `meta`)
const { data: latestPosts } = await useAsyncData(`home-blog-${locale.value}`,
  () => queryCollection('content')
    .select('path', 'title', 'image', 'short', 'created', 'updated')
    .where('path', 'LIKE', localePath(`/blog/`) + '%')
    .order('updated', 'DESC')
    .limit(8)
    .all(),
  {
    transform: updateImagePosts,
  },
)

// ---------------- SEO ----------------
const description = computed(() =>
  loc.value === 'es'
    ? 'Juan Manuel Béc — desarrollador web. Portafolio con proyectos reales (aMule Nuxt, Orca Web, MCP), capturas en vivo, agenda de llamadas y asistente IA local.'
    : 'Juan Manuel Béc — web developer. Portfolio with real projects (aMule Nuxt, Orca Web, MCP), live screenshots, call scheduling and a local AI assistant.',
)

useSeoMeta({
  title: 'Juanman Tech — Web dev, MCP servers & automations',
  ogTitle: 'Juanman Tech — Web dev, MCP servers & automations',
  description,
  ogDescription: description,
  ogType: 'website',
  ogImage: '/image/projects/amule-nuxt.png',
  twitterCard: 'summary_large_image',
  keywords: 'web developer, nuxt, vue, mcp server, home assistant, automation, portfolio, Juan Manuel Béc',
})

// Structured data: Person + ItemList of projects
useHead({
  script: [
    {
      type: 'application/ld+json',
      innerHTML: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Person',
        name: 'Juan Manuel Béc',
        alternateName: 'Juanma',
        url: siteConfig.url,
        sameAs: [
          siteConfig.github,
          siteConfig.linkedin,
        ],
        jobTitle: loc.value === 'es' ? 'Desarrollador web full-stack' : 'Full-stack web developer',
        knowsAbout: ['Nuxt', 'Vue', 'TypeScript', 'MCP', 'Home Assistant', 'Web performance', 'SEO'],
        email: `mailto:${siteConfig.email}`,
      }),
    },
    {
      type: 'application/ld+json',
      innerHTML: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: loc.value === 'es' ? 'Proyectos de Juanman Tech' : 'Juanman Tech projects',
        itemListElement: projects.map((p, i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: p.title,
          url: p.path,
        })),
      }),
    },
  ],
})

defineOgImageScreenshot({
  delay: 2000,
})
</script>

<template>
  <div class="relative w-full min-h-dvh">
    <!-- 3D backdrop: glass heptagon + particles that regroup per section -->
    <div class="pointer-events-none fixed inset-0 -z-10 h-screen w-screen overflow-hidden">
      <ClientOnly>
        <HomeScene :is-spinning="isSpinning" />
      </ClientOnly>
    </div>

    <!-- HERO -->
    <section
      data-scene="hero"
      class="relative mx-auto grid min-h-[100svh] max-w-7xl grid-cols-1 content-center items-center gap-4 px-4 pb-14 pt-20 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:px-8 lg:pt-24"
    >
      <div
        data-scene-anchor
        aria-hidden="true"
        class="mx-auto aspect-square w-[min(74vw,36svh)] lg:order-2 lg:col-span-5 lg:w-full lg:max-w-[34rem]"
      />
      <div class="lg:order-1 lg:col-span-7">
        <span class="mb-6 inline-flex items-center gap-1.5 rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700 ring-1 ring-green-300/40 dark:bg-green-950 dark:text-green-400 dark:ring-green-700/40">
          <span class="relative flex h-2 w-2">
            <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75 motion-reduce:animate-none" />
            <span class="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
          </span>
          {{ $t('home.hero.available') }}
        </span>
        <h1 class="font-display text-balance text-5xl font-semibold leading-[1.04] tracking-tight text-neutral-900 dark:text-white sm:text-6xl xl:text-7xl">
          {{ $t('home.hero.title') }}
        </h1>
        <p class="mt-6 max-w-xl text-pretty text-lg leading-relaxed text-neutral-600 dark:text-neutral-300 sm:text-xl">
          {{ $t('home.hero.subtitle') }}
        </p>
        <div class="mt-9 flex flex-wrap gap-x-3 gap-y-3">
          <UButton
            size="xl"
            trailing-icon="i-heroicons-calendar-days"
            :to="localePath('/contact')"
          >
            {{ $t('home.hero.scheduleCall') }}
          </UButton>
          <UButton
            size="xl"
            color="neutral"
            variant="outline"
            icon="i-heroicons-wrench-screwdriver"
            :to="localePath('/contact') + '#request'"
          >
            {{ $t('home.hero.requestService') }}
          </UButton>
          <a
            href="#work"
            class="inline-flex flex-shrink-0 cursor-pointer items-center gap-x-2.5 rounded-full bg-neutral-50/80 px-3.5 py-2.5 text-base font-medium text-neutral-700 ring-1 ring-inset ring-neutral-300 backdrop-blur hover:bg-neutral-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:bg-neutral-800/60 dark:text-neutral-200 dark:ring-neutral-700 dark:hover:bg-neutral-700/50"
            @click="triggerSpin($event, '#work', false)"
          >
            {{ $t('home.hero.viewWork') }}
            <UIcon name="i-heroicons-arrow-down" class="h-4 w-4" />
          </a>
        </div>
      </div>
    </section>

    <!-- BLOG: latest posts as a horizontal rail; the particles open a book -->
    <BlogRail
      :posts="latestPosts ?? []"
      :all-posts-to="localePath('/blog')"
      @open="triggerSpin"
    />

    <!-- WORK: one chapter per project; the particles build its logo beside a horizontal scroller of details -->
    <section id="work" class="relative">
      <ProjectRunway />
    </section>

    <!-- LIVE SITES -->
    <section data-scene="live" class="relative py-20 sm:py-24">
      <div class="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 sm:px-6 lg:px-8 xl:grid-cols-12 xl:gap-x-10">
        <header class="xl:sticky xl:top-24 xl:col-span-4 xl:self-start">
          <h2 class="font-display text-3xl font-semibold tracking-tight text-neutral-900 dark:text-white">
            {{ $t('home.live.title') }}
          </h2>
          <p class="mt-3 max-w-md text-neutral-500 dark:text-neutral-400">
            {{ $t('home.live.subtitle') }}
          </p>
          <div data-scene-anchor aria-hidden="true" class="mt-4 h-52 w-full sm:h-64 xl:mt-8 xl:aspect-square xl:h-auto" />
        </header>
        <div class="min-w-0 xl:col-span-8 xl:self-start">
          <ProjectsShowcaseGrid :limit="6" live-only />
        </div>
      </div>
    </section>

    <!-- GITHUB ACTIVITY -->
    <section data-scene="github" class="relative py-20 sm:py-24">
      <div class="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 sm:px-6 lg:px-8 xl:grid-cols-12 xl:gap-x-10">
        <header class="xl:sticky xl:top-24 xl:order-2 xl:col-span-4 xl:self-start">
          <h2 class="font-display text-3xl font-semibold tracking-tight text-neutral-900 dark:text-white">
            {{ $t('home.github.title') }}
          </h2>
          <div data-scene-anchor aria-hidden="true" class="mt-4 h-52 w-full sm:h-64 xl:mt-8 xl:aspect-square xl:h-auto" />
        </header>
        <div class="min-w-0 xl:order-1 xl:col-span-8 xl:self-start">
          <ProjectsGithubActivity />
        </div>
      </div>
    </section>

    <!-- AI CHAT -->
    <section data-scene="chat" class="relative py-20 sm:py-24">
      <div class="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 sm:px-6 lg:px-8 xl:grid-cols-12 xl:gap-x-10">
        <header class="xl:sticky xl:top-24 xl:col-span-4 xl:self-start">
          <h2 class="font-display text-3xl font-semibold tracking-tight text-neutral-900 dark:text-white">
            {{ $t('home.chat.title') }}
          </h2>
          <p class="mt-3 max-w-md text-neutral-500 dark:text-neutral-400">
            {{ $t('home.chat.subtitle') }}
          </p>
          <div data-scene-anchor aria-hidden="true" class="mt-4 h-52 w-full sm:h-64 xl:mt-8 xl:aspect-square xl:h-auto" />
        </header>
        <div class="min-w-0 xl:col-span-8 xl:self-start">
          <div class="mx-auto max-w-2xl">
            <AiLocalChat />
          </div>
        </div>
      </div>
    </section>

    <!-- SERVICES -->
    <section data-scene="services" class="relative py-20 sm:py-24">
      <div class="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 sm:px-6 lg:px-8 xl:grid-cols-12 xl:gap-x-10">
        <header class="xl:sticky xl:top-24 xl:order-2 xl:col-span-4 xl:self-start">
          <h2 class="font-display text-3xl font-semibold tracking-tight text-neutral-900 dark:text-white">
            {{ $t('home.services.title') }}
          </h2>
          <p class="mt-3 max-w-md text-neutral-500 dark:text-neutral-400">
            {{ $t('home.services.subtitle') }}
          </p>
          <div data-scene-anchor aria-hidden="true" class="mt-4 h-52 w-full sm:h-64 xl:mt-8 xl:aspect-square xl:h-auto" />
        </header>
        <div class="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-3 xl:order-1 xl:col-span-8 xl:self-start">
          <UCard
            v-for="svc in services"
            :key="svc.id"
            class="h-full"
          >
            <div class="flex h-full flex-col gap-3">
              <UIcon :name="svc.icon" class="h-8 w-8 text-indigo-500" />
              <h3 class="font-semibold text-neutral-900 dark:text-white">{{ svc.title[loc] }}</h3>
              <p class="flex-1 text-sm text-neutral-600 dark:text-neutral-300">{{ svc.description[loc] }}</p>
              <ul class="space-y-1 text-xs text-neutral-500 dark:text-neutral-400">
                <li v-for="d in svc.deliverables[loc]" :key="d" class="flex items-center gap-1.5">
                  <UIcon name="i-heroicons-check" class="h-3.5 w-3.5 text-green-500" />
                  {{ d }}
                </li>
              </ul>
              <UButton
                size="sm"
                variant="outline"
                color="neutral"
                class="mt-2 self-start"
                :to="localePath('/contact') + '#request'"
              >
                {{ $t('home.services.cta') }}
              </UButton>
            </div>
          </UCard>
        </div>
      </div>
    </section>

    <!-- CLOSING: the heptagon returns around the call to action -->
    <section data-scene="end" class="relative grid min-h-[88svh] content-center justify-items-center gap-6 px-4 py-16">
      <!-- phones: the ring sits above the text; wider screens: it frames the text -->
      <div
        data-scene-anchor
        aria-hidden="true"
        class="h-[min(64vw,32svh)] w-[min(64vw,32svh)] sm:absolute sm:left-1/2 sm:top-1/2 sm:h-[min(92vw,74svh)] sm:w-[min(92vw,74svh)] sm:-translate-x-1/2 sm:-translate-y-1/2"
      />
      <div class="relative max-w-md text-center">
        <h2 class="font-display text-balance text-3xl font-semibold tracking-tight text-neutral-900 dark:text-white sm:text-4xl">
          {{ $t('home.end.title') }}
        </h2>
        <p class="mx-auto mt-4 max-w-[18.5rem] text-pretty text-neutral-600 dark:text-neutral-300">
          {{ $t('home.end.subtitle') }}
        </p>
        <div class="mt-8 flex flex-wrap justify-center gap-3">
          <UButton
            size="xl"
            trailing-icon="i-heroicons-calendar-days"
            :to="localePath('/contact')"
          >
            {{ $t('home.hero.scheduleCall') }}
          </UButton>
          <UButton
            size="xl"
            color="neutral"
            variant="outline"
            icon="i-heroicons-wrench-screwdriver"
            class="bg-white/70 backdrop-blur dark:bg-neutral-900/60"
            :to="localePath('/contact') + '#request'"
          >
            {{ $t('home.hero.requestService') }}
          </UButton>
        </div>
      </div>
    </section>
  </div>
</template>

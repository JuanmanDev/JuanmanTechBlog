<script setup lang="ts">
import { workProfile } from '~/data/workProfile'
import { siteConfig } from '~/data/projects'

const { locale } = useI18n()
const localePath = useLocalePath()
const loc = computed(() => (locale.value === 'es' ? 'es' : 'en'))
const profile = computed(() => workProfile[loc.value])

const description = computed(() => profile.value.lede)

useSeoMeta({
  title: () => `${profile.value.title} — ${siteConfig.name}`,
  ogTitle: () => profile.value.title,
  description,
  ogDescription: description,
  ogType: 'profile',
})

useHead(() => ({
  script: [
    {
      type: 'application/ld+json',
      innerHTML: JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'ProfilePage',
        mainEntity: {
          '@type': 'Person',
          name: 'Juan Manuel Bécares',
          alternateName: 'Juanma',
          url: siteConfig.url,
          jobTitle: profile.value.role,
          worksFor: {
            '@type': 'Organization',
            name: 'TUI Musement',
          },
          sameAs: [siteConfig.github, siteConfig.linkedin],
        },
      }),
    },
  ],
}))
</script>

<template>
  <article class="mx-auto w-full max-w-3xl px-4 pb-24 pt-28 text-neutral-900 dark:text-white sm:px-6">
    <p class="text-sm font-medium text-neutral-500 dark:text-neutral-400">
      {{ profile.kicker }}
    </p>
    <h1 class="mt-2 font-display text-4xl font-semibold tracking-tight sm:text-5xl">
      {{ profile.title }}
    </h1>
    <p class="mt-4 text-lg text-neutral-700 dark:text-neutral-200">
      {{ profile.role }}
    </p>
    <p class="mt-1 font-mono text-sm text-neutral-500 dark:text-neutral-400">
      {{ profile.org }} · {{ profile.dates }}
    </p>
    <p class="mt-6 text-pretty leading-relaxed text-neutral-700 dark:text-neutral-300">
      {{ profile.lede }}
    </p>

    <dl class="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3">
      <div
        v-for="metric in profile.metrics"
        :key="metric.label"
        class="rounded-2xl bg-white/80 p-4 ring-1 ring-neutral-200 dark:bg-neutral-900/70 dark:ring-neutral-800"
      >
        <dt class="font-display text-2xl font-semibold tabular-nums">
          {{ metric.value }}
        </dt>
        <dd class="mt-1 text-sm leading-snug text-neutral-600 dark:text-neutral-400">
          {{ metric.label }}
        </dd>
      </div>
    </dl>

    <section v-for="section in profile.sections" :key="section.title" class="mt-12">
      <h2 class="text-2xl font-semibold tracking-tight">
        {{ section.title }}
      </h2>
      <p class="mt-3 leading-relaxed text-neutral-700 dark:text-neutral-300">
        {{ section.body }}
      </p>
      <ul class="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
        <li v-for="point in section.points" :key="point">
          {{ point }}
        </li>
      </ul>
    </section>

    <section class="mt-12">
      <h2 class="text-2xl font-semibold tracking-tight">
        {{ profile.practicesTitle }}
      </h2>
      <p class="mt-3 text-neutral-600 dark:text-neutral-400">
        {{ profile.practicesIntro }}
      </p>
      <dl class="mt-4 divide-y divide-neutral-200 dark:divide-neutral-800">
        <div v-for="row in profile.practices" :key="row.practice" class="grid gap-1 py-3 sm:grid-cols-2 sm:gap-6">
          <dt class="font-medium">
            {{ row.practice }}
          </dt>
          <dd class="text-sm text-neutral-600 dark:text-neutral-400">
            {{ row.prevents }}
          </dd>
        </div>
      </dl>
    </section>

    <section class="mt-12">
      <h2 class="text-2xl font-semibold tracking-tight">
        {{ profile.winsTitle }}
      </h2>
      <ul class="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
        <li v-for="win in profile.wins" :key="win">
          {{ win }}
        </li>
      </ul>
    </section>

    <p class="mt-12 text-sm leading-relaxed text-neutral-500 dark:text-neutral-400">
      {{ profile.source }}
    </p>

    <p class="mt-8">
      <NuxtLink :to="localePath('/cv')" class="text-sm font-medium underline-offset-4 hover:underline">
        {{ $t('cv.nav') }}
      </NuxtLink>
    </p>
  </article>
</template>

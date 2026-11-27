<script setup lang="ts">
import { siteConfig } from '~/data/projects'

const { locale, t } = useI18n()
const loc = computed(() => (locale.value === 'es' ? 'es' : 'en'))

useSeoMeta({
  title: computed(() => (loc.value === 'es' ? 'Contacto — Juanman Tech' : 'Contact — Juanman Tech')),
  ogTitle: computed(() => (loc.value === 'es' ? 'Contacto — Juanman Tech' : 'Contact — Juanman Tech')),
  description: computed(() =>
    loc.value === 'es'
      ? 'Contacta directamente por email o LinkedIn.'
      : 'Reach out directly by email or LinkedIn.'),
  ogDescription: computed(() =>
    loc.value === 'es'
      ? 'Contacta directamente por email o LinkedIn.'
      : 'Reach out directly by email or LinkedIn.'),
})

const copied = ref(false)
let copyTimer: ReturnType<typeof setTimeout> | undefined

async function copyEmail() {
  if (!import.meta.client || !navigator?.clipboard) return
  await navigator.clipboard.writeText(siteConfig.email)
  copied.value = true
  clearTimeout(copyTimer)
  copyTimer = setTimeout(() => {
    copied.value = false
  }, 2000)
}

onBeforeUnmount(() => {
  clearTimeout(copyTimer)
})
</script>

<template>
  <div class="relative min-h-[calc(100dvh-10rem)] w-full overflow-hidden">
    <DecorationMessages class="pointer-events-none absolute inset-0 -z-10 h-full w-full opacity-75" />

    <div class="mx-auto flex min-h-[calc(100dvh-10rem)] max-w-3xl items-center justify-center px-4 pt-28 pb-16 sm:px-6">
      <div class="w-full rounded-3xl border border-neutral-200/80 bg-white/80 p-7 text-center shadow-sm backdrop-blur-md dark:border-neutral-800/80 dark:bg-neutral-950/75 sm:p-12">
        <span class="mb-5 inline-flex items-center gap-1.5 rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700 ring-1 ring-green-300/40 dark:bg-green-950 dark:text-green-400 dark:ring-green-700/40">
          <span class="relative flex h-2 w-2">
            <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75 motion-reduce:animate-none" />
            <span class="relative inline-flex h-2 w-2 rounded-full bg-green-500" />
          </span>
          {{ $t('home.hero.available') }}
        </span>

        <h1 class="font-display text-4xl font-semibold tracking-tight text-neutral-900 dark:text-white sm:text-6xl">
          {{ $t('contact.title') }}
        </h1>
        <p class="mx-auto mt-4 max-w-md text-base leading-relaxed text-neutral-600 dark:text-neutral-300 sm:text-lg">
          {{ $t('contact.subtitle') }}
        </p>

        <div class="mt-8 grid grid-cols-1 gap-4 text-left sm:grid-cols-2">
          <a
            :href="`mailto:${siteConfig.email}`"
            class="group flex flex-col justify-between gap-4 rounded-2xl border border-neutral-200 bg-white/90 p-5 transition hover:-translate-y-0.5 hover:border-neutral-400 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:border-neutral-800 dark:bg-neutral-900/90 dark:hover:border-neutral-600"
          >
            <div class="flex items-center justify-between">
              <span class="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-white">
                <UIcon name="i-heroicons-envelope" class="h-5 w-5" />
              </span>
              <UIcon
                name="i-heroicons-arrow-up-right"
                class="h-4 w-4 text-neutral-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-neutral-700 dark:group-hover:text-neutral-200"
              />
            </div>
            <div>
              <h2 class="text-base font-semibold text-neutral-900 dark:text-white">
                Email
              </h2>
              <p class="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                {{ $t('contact.emailDesc') }}
              </p>
            </div>
          </a>

          <a
            :href="`${siteConfig.linkedin}?ref=juanman.tech`"
            target="_blank"
            rel="noopener noreferrer"
            class="group flex flex-col justify-between gap-4 rounded-2xl border border-neutral-200 bg-white/90 p-5 transition hover:-translate-y-0.5 hover:border-neutral-400 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:border-neutral-800 dark:bg-neutral-900/90 dark:hover:border-neutral-600"
          >
            <div class="flex items-center justify-between">
              <span class="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-neutral-100 text-neutral-900 dark:bg-neutral-800 dark:text-white">
                <UIcon name="i-simple-icons-linkedin" class="h-5 w-5" />
              </span>
              <UIcon
                name="i-heroicons-arrow-up-right"
                class="h-4 w-4 text-neutral-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-neutral-700 dark:group-hover:text-neutral-200"
              />
            </div>
            <div>
              <h2 class="text-base font-semibold text-neutral-900 dark:text-white">
                LinkedIn
              </h2>
              <p class="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                {{ $t('contact.linkedinDesc') }}
              </p>
            </div>
          </a>
        </div>

        <div class="mt-6 flex flex-wrap items-center justify-center gap-2 text-sm text-neutral-500 dark:text-neutral-400">
          <span class="font-mono text-xs sm:text-sm break-all">{{ siteConfig.email }}</span>
          <UButton
            size="xs"
            color="neutral"
            variant="ghost"
            :icon="copied ? 'i-heroicons-check' : 'i-heroicons-clipboard-document'"
            @click="copyEmail"
          >
            {{ copied ? t('contact.copied') : t('contact.copyEmail') }}
          </UButton>
        </div>
      </div>
    </div>
  </div>
</template>

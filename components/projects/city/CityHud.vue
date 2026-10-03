<script setup lang="ts">
/**
 * Heads-up display shared by the city views: title, view switcher,
 * time-of-day chips, sound toggle, security score and toasts.
 */
import type { TodMode } from './stage'

import type { CityToast } from './types'

const props = defineProps<{
  loc: 'en' | 'es'
  title: string
  subtitle: string
  caught: number
  breaches: number
  toasts: CityToast[]
  altView: { to: string, label: string, icon: string }
}>()

const tod = defineModel<TodMode>('tod', { required: true })
const sound = defineModel<boolean>('sound', { required: true })

const t = (en: string, es: string) => (props.loc === 'es' ? es : en)

const todOptions = computed<{ id: TodMode, icon: string, label: string }[]>(() => [
  { id: 'auto', icon: 'i-heroicons-clock', label: t('Live', 'Real') },
  { id: 'dawn', icon: 'i-heroicons-sparkles', label: t('Dawn', 'Alba') },
  { id: 'day', icon: 'i-heroicons-sun', label: t('Day', 'Día') },
  { id: 'sunset', icon: 'i-heroicons-fire', label: t('Sunset', 'Ocaso') },
  { id: 'night', icon: 'i-heroicons-moon', label: t('Night', 'Noche') },
])

const toneClass: Record<CityToast['tone'], string> = {
  info: 'bg-neutral-900/85 text-white dark:bg-white/90 dark:text-neutral-900',
  warn: 'bg-amber-500/95 text-white',
  good: 'bg-emerald-600/95 text-white',
  bad: 'bg-red-600/95 text-white',
}
const toneIcon: Record<CityToast['tone'], string> = {
  info: 'i-heroicons-information-circle',
  warn: 'i-heroicons-exclamation-triangle',
  good: 'i-heroicons-hand-raised',
  bad: 'i-heroicons-bell-alert',
}
</script>

<template>
  <div class="pointer-events-none absolute inset-0 z-20">
    <!-- title + controls -->
    <div class="absolute left-0 right-0 top-16 px-4 sm:top-20 sm:px-6">
      <div class="mx-auto flex max-w-7xl items-start justify-between gap-3">
        <!-- on phones the chips are icon-only so the whole HUD fits one row -->
        <div class="pointer-events-auto min-w-0 max-w-md flex-1 rounded-2xl sm:flex-none bg-white/70 p-3 shadow-lg ring-1 ring-black/5 backdrop-blur-md dark:bg-neutral-900/70 dark:ring-white/10">
          <h1 class="text-xl font-bold tracking-tight text-neutral-900 dark:text-white sm:text-2xl">
            {{ title }}
          </h1>
          <p class="mt-1 hidden text-sm text-neutral-600 dark:text-neutral-300 sm:block">
            {{ subtitle }}
          </p>
          <div class="mt-2.5 flex flex-wrap items-center gap-1">
            <button
              v-for="o in todOptions"
              :key="o.id"
              type="button"
              class="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium transition"
              :class="tod === o.id
                ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900'
                : 'bg-black/5 text-neutral-600 hover:bg-black/10 dark:bg-white/10 dark:text-neutral-300 dark:hover:bg-white/20'"
              :aria-label="o.label"
              :aria-pressed="tod === o.id"
              :title="o.label"
              @click="tod = o.id"
            >
              <UIcon :name="o.icon" class="h-3.5 w-3.5" /><span class="hidden sm:inline">{{ o.label }}</span>
            </button>
            <button
              type="button"
              class="ml-1 inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium transition"
              :class="sound ? 'bg-primary-500 text-white' : 'bg-black/5 text-neutral-600 hover:bg-black/10 dark:bg-white/10 dark:text-neutral-300'"
              :aria-pressed="sound"
              :aria-label="t('Sound', 'Sonido')"
              :title="t('Sound', 'Sonido')"
              @click="sound = !sound"
            >
              <UIcon :name="sound ? 'i-heroicons-speaker-wave' : 'i-heroicons-speaker-x-mark'" class="h-3.5 w-3.5" />
              <span class="hidden sm:inline">{{ t('Sound', 'Sonido') }}</span>
            </button>
          </div>
        </div>

        <div class="pointer-events-auto flex shrink-0 flex-col items-end gap-2">
          <UButton :to="altView.to" :icon="altView.icon" color="neutral" variant="solid" class="shadow-lg" :aria-label="altView.label">
            <span class="hidden sm:inline">{{ altView.label }}</span>
          </UButton>
          <!-- the robber score only shows up once the mini-game has started -->
          <div v-if="caught || breaches" class="flex items-center gap-2 rounded-full bg-white/70 px-3 py-1.5 text-xs font-medium shadow ring-1 ring-black/5 backdrop-blur-md dark:bg-neutral-900/70 dark:ring-white/10">
            <UIcon name="i-heroicons-shield-check" class="h-4 w-4 text-emerald-500" />
            <span class="text-neutral-700 dark:text-neutral-200">{{ t('Caught', 'Atrapados') }} <b>{{ caught }}</b></span>
            <span class="text-neutral-300 dark:text-neutral-600">|</span>
            <UIcon name="i-heroicons-bell-alert" class="h-4 w-4 text-red-500" />
            <span class="text-neutral-700 dark:text-neutral-200">{{ t('Breaches', 'Robos') }} <b>{{ breaches }}</b></span>
          </div>
        </div>
      </div>
    </div>

    <!-- toasts -->
    <div class="absolute bottom-36 left-1/2 flex w-[92vw] max-w-sm -translate-x-1/2 flex-col items-center gap-2 sm:bottom-auto sm:top-24">
      <TransitionGroup name="toast">
        <div
          v-for="toast in toasts"
          :key="toast.id"
          class="flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium shadow-xl backdrop-blur"
          :class="toneClass[toast.tone]"
        >
          <UIcon :name="toneIcon[toast.tone]" class="h-4 w-4 shrink-0" />
          <span>{{ toast.text }}</span>
        </div>
      </TransitionGroup>
    </div>

    <slot />
  </div>
</template>

<style scoped>
.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.3s ease, transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(-12px) scale(0.9);
}
</style>

<script setup lang="ts">
const route = useRoute()

const localePath = useLocalePath()
const t = useI18n().t

const links = computed(() => [{
  label: t('start'),
  to: localePath('/'),
  icon: 'i-heroicons-home',
  active: route.path === localePath('/'),
}, {
  label: t('city.nav'),
  to: localePath('/city'),
  icon: 'i-heroicons-building-office-2',
  active: route.path.startsWith(localePath('/city')),
}, {
  label: t('blog'),
  to: localePath('/blog'),
  icon: 'i-heroicons-newspaper',
  active: route.path.startsWith(localePath('/blog')),
}, {
  label: t('cv.nav'),
  to: localePath('/cv'),
  icon: 'i-heroicons-identification',
  active: route.path.startsWith(localePath('/cv')),
}, {
  label: t('contact.title'),
  to: localePath('/contact'),
  icon: 'i-heroicons-chat-bubble-left-right',
  active: route.path === localePath('/contact'),
}])

const menu = ref(false)

// on change page hide menu
watch(() => route.path, () => {
  menu.value = false
})

defineOgImageScreenshot()
</script>

<template>
  <header class="border-b border-neutral-200 dark:border-neutral-800 -mb-px fixed top-0 z-50 lg:!border-transparent bg-neutral-50/75 dark:bg-neutral-950/75 backdrop-blur w-full py-3">
    <div class="mx-auto px-4 sm:px-6 lg:px-8 max-w-7xl flex items-center justify-between gap-3 h-[--header-height]">
      <NuxtLink
        :to="localePath('/')"
        class="flex flex-shrink-0 items-center gap-2 text-xl font-bold text-neutral-900 dark:text-white"
        aria-label="Juanman Tech — home"
      >
        <!-- the site's heptagon, with the scene's dawn gradient -->
        <svg class="h-7 w-7" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="brand-dawn" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stop-color="#4f46e5" />
              <stop offset="0.35" stop-color="#8b5cf6" />
              <stop offset="0.7" stop-color="#ec4899" />
              <stop offset="1" stop-color="#f59e0b" />
            </linearGradient>
          </defs>
          <polygon points="12,2 19.82,5.77 21.75,14.23 16.34,21.01 7.66,21.01 2.25,14.23 4.18,5.77" stroke="url(#brand-dawn)" stroke-width="2" stroke-linejoin="miter" />
          <polygon points="12,7 15.91,8.88 16.88,13.12 14.17,16.5 9.83,16.5 7.12,13.12 8.09,8.88" class="fill-neutral-900 dark:fill-white" opacity="0.85" />
        </svg>
        <span>Juanman Tech</span>
      </NuxtLink>

      <ul class="items-center ring-1 ring-neutral-200 dark:ring-neutral-800 px-3 gap-x-0 rounded-full hidden md:flex">
        <li v-for="link in links" :key="link.to" class="relative">
          <NuxtLink
            :to="link.to"
            :aria-current="link.active ? 'page' : undefined"
            :class="[
              'text-sm/6 flex items-center gap-1 py-2 px-3 lg:px-4 font-medium transition-colors relative after:absolute after:-bottom-px after:inset-x-2 after:h-px after:rounded-full after:opacity-0 after:bg-neutral-900 dark:after:bg-white after:transition-opacity',
              link.active
                ? 'text-neutral-900 dark:text-white after:opacity-100'
                : 'text-neutral-500 hover:text-neutral-700 dark:text-neutral-400 dark:hover:text-neutral-200',
            ]"
          >
            <span v-if="link.icon" :class="link.icon" aria-hidden="true" />
            {{ link.label }}
          </NuxtLink>
        </li>
      </ul>

      <div class="hidden md:flex items-center gap-3">
        <LanguageSwitcher />
        <UButton
          class="hidden lg:inline-flex"
          trailing-icon="i-heroicons-calendar-days"
          :to="localePath('/contact')"
        >
          {{ $t('home.hero.scheduleCall') }}
        </UButton>
      </div>

      <UPopover v-model:open="menu" overlay class="block md:hidden">
        <UButton
          color="neutral"
          variant="ghost"
          icon="i-heroicons-bars-3"
          class="h-11 w-11 justify-center"
          :aria-label="$t('menu')"
        />

        <template #content>
          <div class="p-4 w-64 md:hidden">
            <nav class="space-y-1">
              <NuxtLink
                v-for="link in links"
                :key="link.to"
                :to="link.to"
                :aria-current="link.active ? 'page' : undefined"
                class="flex items-center gap-2 p-2.5 rounded-md transition-colors"
                :class="[
                  link.active
                    ? 'bg-neutral-100 dark:bg-neutral-800 text-neutral-900 dark:text-white'
                    : 'text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white hover:bg-neutral-50 dark:hover:bg-neutral-800',
                ]"
              >
                <span v-if="link.icon" :class="link.icon" aria-hidden="true" />
                {{ link.label }}
              </NuxtLink>
            </nav>

            <UButton
              block
              class="mt-4"
              trailing-icon="i-heroicons-calendar-days"
              :to="localePath('/contact')"
            >
              {{ $t('home.hero.scheduleCall') }}
            </UButton>
            <LanguageSwitcher class="w-full mt-3" />
          </div>
        </template>
      </UPopover>
    </div>
  </header>
</template>

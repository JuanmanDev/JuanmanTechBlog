<script setup lang="ts">
import { siteConfig } from '~/data/projects'

const localePath = useLocalePath()
const { t } = useI18n()

const links = computed(() => [
  { label: t('start'), to: localePath('/') },
  { label: t('city.nav'), to: localePath('/city') },
  { label: t('blog'), to: localePath('/blog') },
  { label: t('cv.nav'), to: localePath('/cv') },
  { label: t('cv.full_profile'), to: localePath('/work') },
  { label: t('contact.title'), to: localePath('/contact') },
])

const socials = [
  { label: 'GitHub', icon: 'i-simple-icons-github', to: `${siteConfig.github}?ref=juanman.tech_footer` },
  { label: 'LinkedIn', icon: 'i-simple-icons-linkedin', to: `${siteConfig.linkedin}?ref=juanman.tech_footer` },
  { label: 'Email', icon: 'i-heroicons-envelope', to: `mailto:${siteConfig.email}` },
]

const year = new Date().getFullYear()
</script>

<template>
  <footer class="border-t border-neutral-200 dark:border-neutral-800 bg-neutral-50/75 dark:bg-neutral-950/75 backdrop-blur w-full">
    <div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div class="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
        <nav :aria-label="t('footer.nav')">
          <ul class="flex flex-wrap gap-x-5 gap-y-1 text-sm">
            <li v-for="link in links" :key="link.to">
              <NuxtLink
                :to="link.to"
                class="inline-flex min-h-11 items-center text-neutral-600 underline-offset-4 hover:text-neutral-900 hover:underline dark:text-neutral-400 dark:hover:text-white"
              >
                {{ link.label }}
              </NuxtLink>
            </li>
          </ul>
        </nav>

        <div class="flex items-center gap-1">
          <UButton
            v-for="s in socials"
            :key="s.label"
            :to="s.to"
            :target="s.to.startsWith('http') ? '_blank' : undefined"
            :icon="s.icon"
            :aria-label="s.label"
            color="neutral"
            variant="ghost"
            class="h-11 w-11 justify-center"
          />
          <ButtonsColorModeButton class="h-11 w-11 justify-center" />
        </div>
      </div>

      <div class="mt-6 flex flex-col gap-2 border-t border-neutral-200 pt-6 text-sm text-neutral-500 dark:border-neutral-800 dark:text-neutral-400 sm:flex-row sm:items-center sm:justify-between">
        <p>© {{ year }} {{ siteConfig.author }}</p>
        <p>
          {{ t('footer.builtWith') }} ·
          <a
            href="https://github.com/JuanmanDev/JuanmanTechBlog?ref=juanman.tech_footer"
            target="_blank"
            rel="noopener"
            class="underline-offset-4 hover:text-neutral-900 hover:underline dark:hover:text-white"
          >{{ t('footer.source') }}</a>
        </p>
      </div>
    </div>
  </footer>
</template>

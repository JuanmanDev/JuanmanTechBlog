<script setup lang="ts">
/**
 * Live "latest jobs" panel fed by /api/github/repos (GitHub API with fallback).
 */
const { locale } = useI18n()

interface RepoDto {
  name: string
  description: string | null
  htmlUrl: string
  language: string | null
  pushedAt: string
  stars: number
  topics: string[]
}

const { data, status } = await useFetch<{ repos: RepoDto[], source: 'live' | 'fallback' | 'cache' }>('/api/github/repos', {
  key: 'github-repos',
  lazy: true,
})

const repos = computed(() => data.value?.repos ?? [])

const langColors: Record<string, string> = {
  TypeScript: '#3178c6',
  JavaScript: '#f1e05a',
  Vue: '#41b883',
  Python: '#3572A5',
  Shell: '#89e051',
  HTML: '#e34c26',
  Ruby: '#701516',
  Java: '#b07219',
  Arduino: '#bd79d1',
  CSS: '#563d7c',
  C: '#555555',
}

function relativeTime(iso: string) {
  const date = new Date(iso)
  const rtf = new Intl.RelativeTimeFormat(locale.value, { numeric: 'auto' })
  const diffDays = Math.round((date.getTime() - Date.now()) / 86400000)
  if (Math.abs(diffDays) >= 30) {
    const months = Math.round(diffDays / 30)
    return rtf.format(months, 'month')
  }
  return rtf.format(diffDays, 'day')
}
</script>

<template>
  <div>
    <div class="flex items-center justify-between gap-4 mb-4 flex-wrap">
      <p class="text-sm text-neutral-500 dark:text-neutral-400">
        {{ $t('home.github.subtitle') }}
      </p>
      <span
        v-if="status === 'success' && data?.source === 'live'"
        class="inline-flex items-center gap-1.5 text-xs font-medium text-green-600 dark:text-green-400"
      >
        <span class="relative flex h-2 w-2">
          <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
          <span class="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
        </span>
        live
      </span>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-2 gap-4">
      <a
        v-for="repo in repos"
        :key="repo.name"
        :href="repo.htmlUrl"
        target="_blank"
        rel="noopener noreferrer"
        class="group flex flex-col gap-2 p-4 rounded-xl ring-1 ring-neutral-200 dark:ring-neutral-800 bg-white/70 dark:bg-neutral-900/70 hover:ring-indigo-400 dark:hover:ring-indigo-500 hover:-translate-y-0.5 transition-all"
      >
        <div class="flex items-start justify-between gap-2">
          <span class="font-mono text-sm font-semibold text-neutral-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate">
            {{ repo.name }}
          </span>
          <span
            v-if="repo.language"
            class="flex items-center gap-1.5 text-[11px] text-neutral-500 dark:text-neutral-400 flex-shrink-0 mt-0.5"
          >
            <span
              class="w-2.5 h-2.5 rounded-full ring-1 ring-black/10 dark:ring-white/20"
              :style="{ backgroundColor: langColors[repo.language] ?? '#8b8b8b' }"
            />
            {{ repo.language }}
          </span>
        </div>
        <p class="text-xs text-neutral-600 dark:text-neutral-400 line-clamp-3 flex-1">
          {{ repo.description }}
        </p>
        <div class="flex items-center justify-between text-[11px] text-neutral-500 dark:text-neutral-500">
          <span class="inline-flex items-center gap-1">
            <UIcon name="i-heroicons-star" class="w-3.5 h-3.5" />
            {{ repo.stars }}
          </span>
          <span :title="new Date(repo.pushedAt).toLocaleString()">
            {{ $t('home.github.updated') }} {{ relativeTime(repo.pushedAt) }}
          </span>
        </div>
      </a>
    </div>

    <div class="mt-6 flex justify-center">
      <UButton
        to="https://github.com/JuanmanDev?tab=repositories"
        target="_blank"
        rel="noopener noreferrer"
        variant="outline"
        color="neutral"
        trailing-icon="i-heroicons-arrow-top-right-on-square"
      >
        {{ $t('home.github.viewAll') }}
      </UButton>
    </div>
  </div>
</template>

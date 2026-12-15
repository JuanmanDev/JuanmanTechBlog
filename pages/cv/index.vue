<template>
  <section v-if="cv?.basics?.name" class="mx-auto w-full max-w-2xl space-y-8 print:space-y-4 mt-32 print:mt-0 mb-36 px-2 text-black dark:text-white print:text-black">
    <!-- Header Section -->
    <div class="flex items-center justify-between">
      <div class="flex-1 space-y-1.5">
        <h1 class="text-2xl font-bold  ">{{ cv.basics.name }}</h1>
        <p class="max-w-md text-pretty font-mono text-sm opacity-75">
          {{ cv.basics.label }}
        </p>
        <p class="max-w-md items-center text-pretty font-mono text-xs text-foreground">
          <a
class="inline-flex gap-x-1.5 align-baseline leading-none hover:underline" 
             href="https://www.google.com/maps/place/Salamanca" 
             target="_blank"
             rel="noopener noreferrer"
             aria-label="Location">
            <svg
xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" 
                 fill="none" stroke="currentColor" stroke-width="2" class="lucide lucide-globe size-3">
              <circle cx="12" cy="12" r="10"/>
              <path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/>
              <path d="M2 12h20"/>
            </svg>
            {{ cv.basics.location.city }}, {{ cv.basics.location.country }}
          </a>
        </p>
        
        <!-- Contact Links -->
        <div class="flex gap-x-1 pt-1 font-mono text-sm opacity-75 print:hidden space-x-2">
          <a
v-for="profile in screenProfiles" 
             :key="profile.network"
             :href="profile.url"
             target="_blank"
             rel="noopener noreferrer"
             >
            <Icon :name="'uil:' + profile.icon" />
          </a>
        </div>
        
        <!-- Print Contact Info -->
        <div class="hidden gap-x-2 font-mono text-sm print:flex print:text-[12px]">
          <a :href="cv.basics.url" class="underline hover:text-foreground/70">{{ cv.basics.url }}</a>
          <span aria-hidden="true">/</span>
          <a :href="`mailto:${cv.basics.email}`" class="underline hover:text-foreground/70">{{ cv.basics.email }}</a>
          <span aria-hidden="true">/</span>
          <a :href="`tel:${cv.basics.phone}`" class="underline hover:text-foreground/70">{{ cv.basics.phone }}</a>
        </div>
      </div>
      <img :src="cv.basics.image" alt="Profile photo" class=" rounded-full h-20 w-20 bg-white">
    </div>

    <!-- About Section -->
    <section class="flex min-h-0 flex-col gap-y-3 print:gap-y-1">
      <h2 class="text-xl font-bold">{{ $t('cv.about') }}</h2>
      <div class="text-pretty font-mono text-sm opacity-75">
        {{ cv.basics.summary }}
      </div>
    </section>

    <!-- Work Experience -->
    <section class="flex min-h-0 flex-col gap-y-3 print:gap-y-1">
      <h2 class="text-xl font-bold">{{ $t('cv.work_experience') }}</h2>
      <div class="space-y-4" role="feed">
        <article v-for="(job, index) in cv.work" :key="index" class="rounded-lg bg-card py-1">
          <div class="flex flex-col space-y-1.5">
            <div class="flex items-center justify-between gap-x-2 text-base">
              <h3 class="font-semibold leading-none">
                <span class="block sm:inline">{{ job.position }}</span>
                <span class="block sm:inline text-neutral-400"> @&nbsp;{{ job.name }}</span>
              </h3>
              <div class="text-sm tabular-nums text-neutral-500">
                <span class="block sm:inline">{{ formatDate(job.startDate) }}</span>
                <span class="hidden sm:inline"> - </span>
                <span class="block sm:inline">{{ job.endDate ? formatDate(job.endDate) : $t('cv.present') }}</span>
              </div>
            </div>
            <p class="text-pretty font-mono text-sm opacity-75">
              {{ job.summary }}
            </p>
            <ul class="list-inside list-disc pl-4 text-xs opacity-75">
              <li v-for="(highlight, hi) in job.highlights" :key="hi">{{ highlight }}</li>
            </ul>
            <p v-if="!job.endDate" class="print:hidden">
              <NuxtLink :to="localePath('/work')" class="text-xs font-medium text-(--ui-primary) underline-offset-4 hover:underline">
                {{ $t('cv.full_profile') }}
              </NuxtLink>
            </p>
          </div>
        </article>
      </div>
    </section>

    <!-- Education -->
    <section class="flex min-h-0 flex-col gap-y-3 print:gap-y-1">
      <h2 class="text-xl font-bold">{{ $t('cv.education') }}</h2>
      <article v-for="edu in cv.education" :key="edu.institution" class="rounded-lg bg-card">
        <div class="flex items-center justify-between gap-x-2 text-base">
          <h3 class="font-semibold leading-none">{{ edu.institution }}</h3>
          <div class="text-sm tabular-nums text-neutral-500">
            <div class="text-sm tabular-nums text-neutral-500">
              <span class="block sm:inline">{{ formatDate(edu.startDate) }}</span>
              <span class="hidden sm:inline"> - </span>
              <span class="block sm:inline">{{ edu.endDate ? formatDate(edu.endDate) : $t('cv.present') }}</span>
            </div>
          </div>
        </div>
        <p class="text-pretty font-mono text-sm opacity-75">
          {{ edu.title }}
        </p>
        <!-- Add Project Section -->
        <div v-if="edu.project" class="mt-2">
          <div class="flex items-center gap-x-2 justify-between">
            <h4 class="font-medium text-sm">{{ $t('cv.final_project') }}: {{ edu.project.name }}</h4>
            <a
v-if="edu.project.video"
              :href="edu.project.video" 
              target="_blank"
              class="text-xs text-(--ui-primary) hover:underline print:hidden"
              rel="noopener noreferrer">
              <Icon name="uil:video" class="inline-block" /> {{ $t('cv.view_video') }}
            </a>
          </div>
          <p class="text-pretty font-mono text-xs opacity-75 mt-1">
            {{ edu.project.description }}
          </p>
        </div>
      </article>
    </section>

    <!-- Projects -->
    <section class="flex min-h-0 flex-col gap-y-3 print:gap-y-1 print:break-before-page print:pt-4">
      <div class="border-t border-neutral-300 dark:border-neutral-700 print:border-neutral-400 mb-4 print:mb-2" />
      <h2 class="text-xl font-bold">{{ $t('cv.projects') }}</h2>
      <div class="-mx-3 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 print:grid-cols-1">
        <article v-for="project in cv.projects" :key="project.name" class="rounded-lg md:border p-3 print:flex-row print:border-none">
          <div class="space-y-1">
            <div class="print:flex print:flex-row print:justify-between">
              <h3 class="font-semibold tracking-tight text-base">
                <a :href="project.url" target="_blank" class="hover:underline">
                  {{ project.name }}
                </a>
              </h3>
              
              <!-- Print -->
              <div class="hidden gap-x-2 font-mono text-sm print:flex print:text-[12px]">
                <a :href="cv.basics.url" class="underline hover:text-foreground/70">{{ project.url }}</a>
              </div>
            </div>
            <p class="text-pretty font-mono text-xs">{{ project.description }}</p>
            <ul class="mt-2 flex flex-wrap gap-1">
              <li
                v-for="(highlight, hi) in project.highlights" :key="hi"
                class="inline-flex items-center rounded-md  px-2 py-0.5 text-xs font-mono bg-secondary-800 text-secondary-foreground"
              >
                {{ highlight }}
              </li>
            </ul>
          </div>
        </article>
      </div>
    </section>

    <!-- Skills -->
    <section class="flex min-h-0 flex-col gap-y-3 print:gap-y-1">
      <h2 class="text-xl font-bold">{{ $t('cv.skills') }}</h2>
      <ul class="flex flex-wrap gap-1">
        <template v-for="skillgroup in cv.skills" :key="skillgroup.name">
          <li
            v-for="skill in skillgroup.keywords"
            :key="skillgroup.name + skill"
            class="inline-flex items-center rounded-md px-2 py-0.5 text-xs font-mono bg-primary/80 text-(--ui-primary)-foreground "
            :style="'background-color: ' + skillgroup.color + 20"
          >
            {{ skill }}
          </li>
        </template>
      </ul>
    </section>

    <!-- Note -->
    <section class="pt-36 text-center text-sm opacity-50 print:block hidden">
      <p>{{ $t('cv.note') }} <a href="http://juanman.tech/cv" target="_blank" class="underline hover:text-foreground/50">http://juanman.tech/cv</a></p>
    </section>

    
    <section class="pt-36 block print:hidden">  

      <UButton
        target="_blank"
        rel="noopener noreferrer"
        variant="soft"
        class="w-full mb-12 px-4 py-4"
        icon="i-lucide-printer"
        @click="print()"
        >
        {{ $t('cv.print_download') }} 
      </UButton>

      <NuxtLink :to="localePath('/blog/6')" >
        <UAlert
          :title="$t('cv.check_blog')"
          :description="useRequestURL().host + localePath('/blog/6')"
          icon="i-lucide-terminal"
        />
      </NuxtLink>
    </section>
  </section>
</template>
  
<script setup>
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

const { locale } = useI18n()
const localePath = useLocalePath()

useSeoMeta({
  title: () => locale.value === 'es' ? 'CV de Juan Manuel Bécares' : 'CV of Juan Manuel Bécares',
  description: () => locale.value === 'es'
    ? 'Currículum de Juan Manuel Bécares: frontend, tracking y datos en TUI Musement, y proyectos propios en Nuxt, MCP y Home Assistant.'
    : 'Résumé of Juan Manuel Bécares: frontend, tracking and data at TUI Musement, plus Nuxt, MCP and Home Assistant projects.',
  ogType: 'profile',
})

const cv = ref({})

const loadCvData = async (lang) => {
  const data = await import(`../../data/cv/cv_${lang}.data.json`)
  cv.value = data.default
}

// Load initial data
loadCvData(locale.value)

// Watch for language changes
watch(locale, (newLocale) => {
  loadCvData(newLocale)
})

// the phone number goes on the printed / PDF version only, not on the public page
const screenProfiles = computed(() => (cv.value?.basics?.profiles ?? []).filter(p => p.network !== 'Phone'))

const formatDate = (dateString) => {
  if (!dateString) return ''
  const options = { year: 'numeric', month: 'short' }
  return new Date(dateString).toLocaleDateString(locale.value, options)
}

const print = () => {
  window.print()
}
</script>

<style>
  .container {
    max-width: 1200px;
  }

  @media print {
    header, footer {
      display: none;
    }
    body {
      /* color: black; */
      --ui-background: var(--color-neutral-50);
      --ui-foreground: var(--color-neutral-700);
    }
    a, a.underline {
      text-decoration: none;
    }
  }

</style>
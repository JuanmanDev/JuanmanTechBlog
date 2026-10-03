<script setup lang="ts">
const { locale } = useI18n()
const loc = computed(() => (locale.value === 'es' ? 'es' : 'en'))

const requestSection = ref<HTMLElement | null>(null)

useSeoMeta({
  title: computed(() => (loc.value === 'es' ? 'Contacto — Juanman Tech' : 'Contact — Juanman Tech')),
  ogTitle: computed(() => (loc.value === 'es' ? 'Contacto — Juanman Tech' : 'Contact — Juanman Tech')),
  description: computed(() =>
    loc.value === 'es'
      ? 'Agenda una llamada gratuita de 30 minutos o pide un trabajo concreto: web, servidor MCP, automatización.'
      : 'Book a free 30-minute call or request a specific job: web page, MCP server, automation.'),
  ogDescription: computed(() =>
    loc.value === 'es'
      ? 'Agenda una llamada gratuita de 30 minutos o pide un trabajo concreto: web, servidor MCP, automatización.'
      : 'Book a free 30-minute call or request a specific job: web page, MCP server, automation.'),
})

function scrollToRequest() {
  requestSection.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

provide('scrollToRequest', scrollToRequest)
</script>

<template>
  <div class="relative w-full h-full min-h-dvh -mb-36">
    <DecorationMessages class="absolute -z-10 min-h-80 max-h-screen max-w-screen h-full w-full" />
    <div class="pt-[10vh] invisible" />
    <div class="mx-[10vw]">
      <div class="py-[10vh] flex flex-col gap-10 h-full w-full mt-20 bg-primary-50/25 dark:bg-primary-40/25 backdrop-blur px-3 gap-0 center items-center text-center">
        <div>
          <h1 class="text-5xl font-bold tracking-tight text-neutral-900 dark:text-white sm:text-7xl">
            {{ $t('contact.title') }}
          </h1>
          <p class="mt-6 text-lg tracking-tight text-neutral-600 dark:text-neutral-300 max-w-xl mx-auto">
            {{ $t('contact.subtitle') }}
          </p>
        </div>

        <!-- Scheduling + service request -->
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6 w-full max-w-5xl text-left">
          <ContactScheduleCall @scroll-to-request="scrollToRequest" />
          <div :id="'request'" ref="requestSection" class="scroll-mt-24">
            <ContactServiceRequest />
          </div>
        </div>

        <!-- Direct channels -->
        <div class="flex flex-wrap gap-4 justify-center">
          <UButton
            icon="i-simple-icons-linkedin"
            size="xl"
            color="neutral"
            variant="outline"
            class="hover:bg-neutral-100 dark:hover:bg-neutral-900"
            to="https://www.linkedin.com/in/jbecares/?ref=juanman.tech"
            target="_blank"
          >
            LinkedIn
          </UButton>
          <UButton
            icon="i-heroicons-envelope"
            size="xl"
            color="neutral"
            variant="outline"
            class="hover:bg-neutral-100 dark:hover:bg-neutral-900"
            to="mailto:JuanmaDeveloper+contactjuanmantech@outlook.com"
          >
            Email
          </UButton>
          <UButton
            icon="i-simple-icons-github"
            size="xl"
            color="neutral"
            variant="outline"
            class="hover:bg-neutral-100 dark:hover:bg-neutral-900"
            to="https://github.com/JuanmanDev?ref=juanman.tech"
            target="_blank"
          >
            GitHub
          </UButton>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * Service request form: pick a service type (web app, MCP server,
 * automation...), set budget/timeline and describe the job.
 */
import { services } from '~/data/projects'

const { locale, t } = useI18n()
const loc = computed(() => (locale.value === 'es' ? 'es' : 'en'))

const serviceId = ref<string>(services[0]?.id ?? 'web-app')
const budget = ref('')
const timeline = ref('flexible')
const name = ref('')
const email = ref('')
const details = ref('')

const timelines = computed(() => [
  { value: 'flexible', label: t('contact.serviceRequest.flexible') },
  { value: 'weeks', label: t('contact.serviceRequest.weeks') },
  { value: 'urgent', label: t('contact.serviceRequest.urgent') },
])

const budgets = ['< €500', '€500–2k', '€2k–5k', '€5k+']

const selectedService = computed(() => services.find(s => s.id === serviceId.value))

const submitting = ref(false)
const submitted = ref(false)
const errorMsg = ref('')

async function submit() {
  if (submitting.value) return
  errorMsg.value = ''
  submitting.value = true
  try {
    await $fetch('/api/requests', {
      method: 'POST',
      body: {
        kind: 'service',
        name: name.value || undefined,
        email: email.value,
        serviceId: serviceId.value,
        budget: budget.value || undefined,
        timeline: timeline.value,
        details: details.value || undefined,
        locale: loc.value,
      },
    })
    submitted.value = true
  }
  catch (error: unknown) {
    const e = error as { data?: { statusMessage?: string } }
    errorMsg.value = e?.data?.statusMessage || 'Something went wrong — try email instead.'
  }
  finally {
    submitting.value = false
  }
}

/** Prefilled mailto as a no-backend backup */
const mailtoLink = computed(() => {
  const svc = selectedService.value
  const subject = encodeURIComponent(`[Job request] ${svc?.title?.en ?? svc?.id}`)
  const body = encodeURIComponent(
    `Hi Juanma,\n\nService: ${svc?.title?.en}\nBudget: ${budget.value || 'n/a'}\nTimeline: ${timeline.value}\n\n${details.value}\n\n—\n${name.value} (${email.value})`,
  )
  return `mailto:JuanmaDeveloper+contactjuanmantech@outlook.com?subject=${subject}&body=${body}`
})
</script>

<template>
  <div class="ring-1 ring-neutral-200 dark:ring-neutral-800 rounded-2xl bg-white/70 dark:bg-neutral-900/70 backdrop-blur p-5 sm:p-6 flex flex-col gap-5">
    <div>
      <h3 class="text-lg font-semibold text-neutral-900 dark:text-white flex items-center gap-2">
        <UIcon name="i-heroicons-wrench-screwdriver" class="w-5 h-5 text-indigo-500" />
        {{ $t('contact.serviceRequest.title') }}
      </h3>
      <p class="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
        {{ $t('contact.serviceRequest.subtitle') }}
      </p>
    </div>

    <!-- service picker -->
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
      <button
        v-for="svc in services"
        :key="svc.id"
        type="button"
        class="flex flex-col gap-1 p-3 rounded-xl ring-1 text-left transition-all"
        :class="serviceId === svc.id
          ? 'ring-2 ring-indigo-500 bg-indigo-50 dark:bg-indigo-950/60'
          : 'ring-neutral-200 dark:ring-neutral-800 hover:ring-neutral-400 dark:hover:ring-neutral-600'"
        @click="serviceId = svc.id"
      >
        <UIcon :name="svc.icon" class="w-5 h-5 text-indigo-500" />
        <span class="text-sm font-medium text-neutral-900 dark:text-white">{{ svc.title[loc] }}</span>
        <span v-if="svc.duration" class="text-[10px] text-neutral-400 font-mono">
          ~{{ svc.duration }} · {{ $t('contact.serviceRequest.estimate').toLowerCase() }}
        </span>
      </button>
    </div>

    <p v-if="selectedService" class="text-xs text-neutral-500 dark:text-neutral-400 -mt-2">
      {{ selectedService.description[loc] }}
    </p>

    <form v-if="!submitted" class="flex flex-col gap-4" @submit.prevent="submit">
      <div class="grid grid-cols-2 gap-3">
        <UFormField :label="$t('contact.schedule.name')">
          <UInput v-model="name" placeholder="Ada" class="w-full" />
        </UFormField>
        <UFormField :label="$t('contact.schedule.email')">
          <UInput v-model="email" type="email" required placeholder="you@company.com" class="w-full" />
        </UFormField>
      </div>

      <div class="grid grid-cols-2 gap-3">
        <UFormField :label="$t('contact.serviceRequest.budget')">
          <USelect v-model="budget" :items="budgets.map(b => ({ label: b, value: b }))" placeholder="—" class="w-full" />
        </UFormField>
        <UFormField :label="$t('contact.serviceRequest.timeline')">
          <USelect v-model="timeline" :items="timelines" class="w-full" />
        </UFormField>
      </div>

      <UFormField :label="$t('contact.serviceRequest.details')">
        <UTextarea
          v-model="details"
          :rows="4"
          :placeholder="$t('contact.serviceRequest.detailsPlaceholder')"
          class="w-full"
        />
      </UFormField>

      <div class="flex items-center gap-3">
        <UButton type="submit" :loading="submitting" icon="i-heroicons-paper-airplane">
          {{ $t('contact.serviceRequest.submit') }}
        </UButton>
        <UButton
          :to="mailtoLink"
          variant="outline"
          color="neutral"
          icon="i-heroicons-envelope"
        >
          {{ $t('contact.schedule.emailMe') }}
        </UButton>
      </div>

      <p v-if="errorMsg" class="text-sm text-red-500">{{ errorMsg }}</p>
    </form>

    <div v-else class="flex flex-col gap-2 items-start">
      <p class="inline-flex items-center gap-2 text-green-600 dark:text-green-400 font-medium">
        <UIcon name="i-heroicons-check-circle" class="w-5 h-5" />
        {{ $t('contact.serviceRequest.sent') }}
      </p>
    </div>
  </div>
</template>

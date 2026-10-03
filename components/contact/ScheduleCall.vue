<script setup lang="ts">
/**
 * Schedule-a-call panel: next 5 week days, three day-part slots.
 * Requests go to /api/requests; a prefilled mailto is offered as backup.
 */
import { siteConfig } from '~/data/projects'

const { t, locale } = useI18n()

const dayParts = [
  { id: 'morning', label: computed(() => t('contact.schedule.slotMorning')), icon: 'i-heroicons-sun', hours: '09:00–13:00' },
  { id: 'afternoon', label: computed(() => t('contact.schedule.slotAfternoon')), icon: 'i-heroicons-arrow-right-20-solid', hours: '13:00–18:00' },
  { id: 'evening', label: computed(() => t('contact.schedule.slotEvening')), icon: 'i-heroicons-moon', hours: '18:00–21:00' },
] as const

const name = ref('')
const email = ref('')
const topic = ref('web')
const notes = ref('')

/** one meeting room per visit, shared by the server render and hydration */
const meetRoom = useState('contact-meet-room', () => Math.random().toString(36).slice(2, 8))

const topics = [
  { id: 'web', label: 'Web / app' },
  { id: 'mcp', label: 'MCP / AI' },
  { id: 'automation', label: 'Automation' },
  { id: 'other', label: 'Other' },
]

/** next N days excluding weekends */
function nextDays(count: number) {
  const days: Date[] = []
  const cursor = new Date()
  while (days.length < count) {
    cursor.setDate(cursor.getDate() + 1)
    const dow = cursor.getDay()
    if (dow !== 0 && dow !== 6) days.push(new Date(cursor))
  }
  return days
}

const days = nextDays(5)
const selectedDay = ref(0)
const selectedSlot = ref<string>('morning')

const selectedDate = computed(() => days[selectedDay.value])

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
        kind: 'call',
        name: name.value || undefined,
        email: email.value,
        topic: topics.find(x => x.id === topic.value)?.label,
        date: selectedDate.value?.toISOString().slice(0, 10),
        slot: selectedSlot.value,
        details: notes.value || undefined,
        locale: locale.value,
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

const mailtoLink = computed(() => {
  const subject = encodeURIComponent(`[Call] ${topics.find(x => x.id === topic.value)?.label} — ${selectedDate.value?.toISOString().slice(0, 10)} (${selectedSlot.value})`)
  const body = encodeURIComponent(
    `Hi Juanma,\n\nI'd like the ${selectedSlot.value} slot on ${selectedDate.value?.toISOString().slice(0, 10)}.\n\n${notes.value}\n\n—\n${name.value} (${email.value})`,
  )
  return `mailto:${siteConfig.email}?subject=${subject}&body=${body}`
})

const clock = computed(() => {
  const d = new Date()
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }).format(d)
})
</script>

<template>
  <div class="ring-1 ring-neutral-200 dark:ring-neutral-800 rounded-2xl bg-white/70 dark:bg-neutral-900/70 backdrop-blur p-5 sm:p-6 flex flex-col gap-5">
    <div>
      <h3 class="text-lg font-semibold text-neutral-900 dark:text-white flex items-center gap-2">
        <UIcon name="i-heroicons-video-camera" class="w-5 h-5 text-indigo-500" />
        {{ $t('contact.schedule.title') }}
      </h3>
      <p class="text-sm text-neutral-500 dark:text-neutral-400 mt-1">
        {{ $t('contact.schedule.subtitle') }}
      </p>
    </div>

    <form v-if="!submitted" class="flex flex-col gap-4" @submit.prevent="submit">
      <div class="grid grid-cols-2 gap-3">
        <UFormField :label="$t('contact.schedule.name')">
          <UInput v-model="name" :placeholder="'Ada'" class="w-full" />
        </UFormField>
        <UFormField :label="$t('contact.schedule.email')">
          <UInput v-model="email" type="email" required placeholder="you@company.com" class="w-full" />
        </UFormField>
      </div>

      <UFormField :label="$t('contact.schedule.topic')">
        <USelect v-model="topic" :items="topics.map(x => ({ label: x.label, value: x.id }))" class="w-full" />
      </UFormField>

      <!-- day picker -->
      <div>
        <p class="text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-2">
          {{ $t('contact.schedule.timezoneNote') }}
        </p>
        <div class="flex gap-2 overflow-x-auto pb-1">
          <button
            v-for="(day, i) in days"
            :key="day.toISOString()"
            type="button"
            class="flex-shrink-0 flex flex-col items-center px-3 py-2 rounded-xl ring-1 transition-all"
            :class="selectedDay === i
              ? 'ring-2 ring-indigo-500 bg-indigo-50 dark:bg-indigo-950/60'
              : 'ring-neutral-200 dark:ring-neutral-800 hover:ring-neutral-400 dark:hover:ring-neutral-600'"
            @click="selectedDay = i"
          >
            <span class="text-[10px] uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
              {{ day.toLocaleDateString(undefined, { weekday: 'short' }) }}
            </span>
            <span class="text-sm font-semibold text-neutral-900 dark:text-white">
              {{ day.getDate() }}
            </span>
            <span class="text-[10px] text-neutral-400">
              {{ day.toLocaleDateString(undefined, { month: 'short' }) }}
            </span>
          </button>
        </div>
      </div>

      <!-- slot picker -->
      <div class="grid grid-cols-3 gap-2">
        <button
          v-for="part in dayParts"
          :key="part.id"
          type="button"
          class="flex flex-col items-center gap-1 px-2 py-3 rounded-xl ring-1 transition-all"
          :class="selectedSlot === part.id
            ? 'ring-2 ring-indigo-500 bg-indigo-50 dark:bg-indigo-950/60'
            : 'ring-neutral-200 dark:ring-neutral-800 hover:ring-neutral-400 dark:hover:ring-neutral-600'"
          @click="selectedSlot = part.id"
        >
          <UIcon :name="part.icon" class="w-5 h-5 text-indigo-500" />
          <span class="text-xs font-medium text-neutral-900 dark:text-white">{{ part.label.value }}</span>
          <span class="text-[10px] text-neutral-400 font-mono">{{ part.hours }}</span>
        </button>
      </div>

      <UFormField :label="$t('contact.schedule.notes')" optional>
        <UTextarea v-model="notes" :rows="2" class="w-full" />
      </UFormField>

      <div class="flex items-center justify-between gap-3 flex-wrap">
        <UButton type="submit" :loading="submitting" icon="i-heroicons-calendar-days">
          {{ $t('contact.schedule.confirm') }}
        </UButton>
        <div class="flex items-center gap-3">
          <span class="text-xs text-neutral-400 inline-flex items-center gap-1">
            <UIcon name="i-heroicons-clock" class="w-3.5 h-3.5" />
            {{ $t('contact.schedule.time') }}: {{ clock }}
          </span>
          <UButton
            :to="`https://g.co/meet/${meetRoom}`"
            target="_blank"
            variant="outline"
            color="neutral"
            icon="i-heroicons-video-camera"
            :title="$t('contact.schedule.meet')"
          >
            {{ $t('contact.schedule.meet') }}
          </UButton>
        </div>
      </div>

      <p v-if="errorMsg" class="text-sm text-red-500">{{ errorMsg }}</p>
    </form>

    <div v-else class="flex flex-col gap-3 items-start">
      <p class="inline-flex items-center gap-2 text-green-600 dark:text-green-400 font-medium">
        <UIcon name="i-heroicons-check-circle" class="w-5 h-5" />
        {{ $t('contact.schedule.requested') }}
      </p>
      <p class="text-sm text-neutral-500 dark:text-neutral-400">
        {{ selectedDate?.toISOString().slice(0, 10) }} · {{ selectedSlot }} (Europe/Madrid)
      </p>
      <UButton :to="mailtoLink" variant="outline" color="neutral" icon="i-heroicons-envelope">
        {{ $t('contact.schedule.emailMe') }}
      </UButton>
    </div>
  </div>
</template>

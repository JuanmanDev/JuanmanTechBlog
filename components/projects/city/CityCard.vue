<script setup lang="ts">
/**
 * Detail card for anything in the city: a project, my homelab or a cloud.
 * Desktop: floating panel on the right. Mobile: bottom sheet.
 * Positioning lives on the outer wrapper and the animation on the inner
 * panel, so enter/leave transforms never fight the layout transforms.
 */
import { INFRA_LABEL, hostedOn, type CityProject, type InfraId } from './cityData'

const props = defineProps<{
  project: CityProject | null
  loc: 'en' | 'es'
  /** optional carousel controls (street view) */
  index?: number
  total?: number
}>()

const emit = defineEmits<{
  (e: 'close' | 'prev' | 'next'): void
  (e: 'select', id: string): void
}>()

const t = (en: string, es: string) => (props.loc === 'es' ? es : en)

/** images that failed to load fall back to the gradient + glyph hero */
const broken = ref(new Set<string>())
function onImgError(src?: string) {
  if (src) broken.value = new Set([...broken.value, src])
}

const kindLabel = computed(() => {
  const p = props.project
  if (!p) return ''
  if (p.kind === 'cloud') return t('Cloud', 'Nube')
  if (p.kind === 'home') return t('My home', 'Mi casa')
  return t('Project', 'Proyecto')
})

/** projects running on this cloud / on the homelab */
const hosted = computed(() => {
  const p = props.project
  if (!p) return []
  if (p.kind === 'cloud') return hostedOn(p.runsOn[0]!)
  if (p.kind === 'home') return hostedOn('homelab')
  return []
})

const internal = computed(() => !!props.project?.path?.startsWith('/'))
const localePath = useLocalePath()
const visitTo = computed(() => (internal.value ? localePath(props.project!.path!) : props.project?.path))

function openInfra(id: InfraId) {
  emit('select', id === 'homelab' ? 'homelab' : `cloud-${id}`)
}
</script>

<template>
  <div class="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center p-3 sm:inset-y-0 sm:left-auto sm:right-0 sm:items-center sm:p-6 sm:pt-28">
    <!-- desktop: kept below the site header and the view switcher -->
    <Transition name="city-card" mode="out-in">
      <article
        v-if="project"
        :key="project.id"
        class="pointer-events-auto relative flex max-h-[62dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl bg-white/92 shadow-2xl ring-1 ring-black/5 backdrop-blur-xl dark:bg-neutral-900/92 dark:ring-white/10 sm:max-h-[calc(100dvh-9.5rem)] sm:w-[400px]"
      >
        <button
          class="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur transition hover:bg-black/55"
          :aria-label="t('Close', 'Cerrar')"
          @click="emit('close')"
        >
          <UIcon name="i-heroicons-x-mark" class="h-5 w-5" />
        </button>

        <!-- hero -->
        <div class="relative h-32 shrink-0 overflow-hidden sm:h-40" :style="{ background: `linear-gradient(135deg, #${project.color}, #${project.accent})` }">
          <img
            v-if="project.image && !broken.has(project.image)"
            :src="project.image"
            :alt="project.title"
            class="card-img h-full w-full object-cover object-top"
            @error="onImgError(project.image)"
          >
          <div v-else class="relative flex h-full w-full items-center justify-center overflow-hidden">
            <svg viewBox="0 0 24 24" class="absolute -right-6 -top-6 h-44 w-44 rotate-12 fill-white/15"><path v-for="(d, i) in project.glyph" :key="i" :d="d" /></svg>
            <svg viewBox="0 0 24 24" class="h-14 w-14 fill-white/95 drop-shadow-lg"><path v-for="(d, i) in project.glyph" :key="i" :d="d" /></svg>
          </div>
          <div class="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/75 to-transparent" />
          <div class="absolute bottom-3 left-4 right-14 flex items-end gap-3">
            <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl shadow-lg ring-2 ring-white/70" :style="{ backgroundColor: '#' + project.color }">
              <svg viewBox="0 0 24 24" class="h-6 w-6 fill-white"><path v-for="(d, i) in project.glyph" :key="i" :d="d" /></svg>
            </span>
            <div class="min-w-0">
              <span class="text-[10px] font-semibold uppercase tracking-wider text-white/70">{{ kindLabel }}</span>
              <h2 class="truncate text-xl font-bold leading-tight text-white drop-shadow">{{ project.title }}</h2>
              <p class="truncate text-xs text-white/85">{{ project.subtitle[loc] ?? project.subtitle.en }}</p>
            </div>
          </div>
        </div>

        <!-- body -->
        <div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          <div class="flex gap-2.5 rounded-2xl p-3 text-[13px] leading-snug" :style="{ backgroundColor: '#' + project.color + '14' }">
            <UIcon name="i-heroicons-sparkles" class="mt-0.5 h-4 w-4 shrink-0" :style="{ color: '#' + project.color }" />
            <p class="text-neutral-700 dark:text-neutral-200">
              <span class="font-semibold" :style="{ color: '#' + project.color }">{{ t('In the city', 'En la ciudad') }} · </span>
              {{ project.feature[loc] ?? project.feature.en }}
            </p>
          </div>

          <section v-if="project.highlights[loc]?.length">
            <h3 class="mb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
              {{ project.kind === 'project' ? t('What you can do', 'Qué puedes hacer') : t('Highlights', 'Destacado') }}
            </h3>
            <ul class="space-y-1.5">
              <li v-for="(h, i) in project.highlights[loc]" :key="i" class="flex gap-2 text-[13px] leading-snug text-neutral-700 dark:text-neutral-200">
                <span class="mt-[3px] flex h-4 w-4 shrink-0 items-center justify-center rounded-full" :style="{ backgroundColor: '#' + project.color + '22', color: '#' + project.color }">
                  <UIcon name="i-heroicons-check-16-solid" class="h-3 w-3" />
                </span>
                <span>{{ h }}</span>
              </li>
            </ul>
          </section>

          <p class="text-[13px] leading-relaxed text-neutral-600 dark:text-neutral-300">
            {{ project.description[loc] ?? project.description.en }}
          </p>

          <!-- hosting -->
          <section v-if="project.kind !== 'cloud' && (project.runsOn.length || project.services.length)">
            <h3 class="mb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">{{ t('Runs on', 'Dónde corre') }}</h3>
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="r in project.runsOn"
                :key="r"
                type="button"
                class="inline-flex items-center gap-1.5 rounded-full py-1 pl-1 pr-2.5 text-[12px] font-semibold text-white shadow-sm transition hover:scale-105"
                :style="{ backgroundColor: '#' + INFRA_LABEL[r].color }"
                :title="t('Show it in the sky', 'Verlo en el cielo')"
                @click="openInfra(r)"
              >
                <span class="flex h-5 w-5 items-center justify-center rounded-full bg-white/20">
                  <svg viewBox="0 0 24 24" class="h-3 w-3 fill-white"><path v-for="(d, i) in INFRA_LABEL[r].glyph" :key="i" :d="d" /></svg>
                </span>
                {{ INFRA_LABEL[r].title }}
              </button>
              <span
                v-for="s in project.services"
                :key="s"
                class="rounded-full bg-neutral-100 px-2.5 py-1 text-[12px] font-medium text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300"
              >{{ s }}</span>
            </div>
          </section>

          <!-- what lives here (clouds / homelab) -->
          <section v-if="hosted.length">
            <h3 class="mb-2 text-[11px] font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400">{{ t('What runs here', 'Qué corre aquí') }}</h3>
            <div class="grid grid-cols-2 gap-1.5">
              <button
                v-for="h in hosted"
                :key="h.id"
                type="button"
                class="flex items-center gap-2 rounded-xl p-1.5 text-left text-[12px] font-medium text-neutral-800 ring-1 ring-black/5 transition hover:bg-neutral-100 dark:text-neutral-100 dark:ring-white/10 dark:hover:bg-neutral-800"
                @click="emit('select', h.id)"
              >
                <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg" :style="{ backgroundColor: '#' + h.color }">
                  <svg viewBox="0 0 24 24" class="h-3.5 w-3.5 fill-white"><path v-for="(d, i) in h.glyph" :key="i" :d="d" /></svg>
                </span>
                <span class="truncate">{{ h.title }}</span>
              </button>
            </div>
          </section>

          <div v-if="project.tags.length || project.year || project.secure" class="flex flex-wrap gap-1.5">
            <span v-if="project.year" class="rounded-full bg-neutral-900 px-2 py-0.5 text-[11px] font-medium text-white dark:bg-white dark:text-neutral-900">{{ project.year }}</span>
            <span v-if="project.secure" class="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
              <UIcon name="i-heroicons-shield-check" class="h-3 w-3" />{{ t('Guarded', 'Vigilado') }}
            </span>
            <span
              v-for="tag in project.tags"
              :key="tag"
              class="rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset"
              :style="{ color: '#' + project.color, '--tw-ring-color': '#' + project.color + '55' }"
            >{{ tag }}</span>
          </div>
        </div>

        <!-- actions -->
        <div class="flex shrink-0 items-center gap-2 border-t border-black/5 p-3 dark:border-white/10">
          <UButton
            v-if="visitTo"
            :to="visitTo"
            :target="internal ? undefined : '_blank'"
            :rel="internal ? undefined : 'noopener noreferrer'"
            :icon="internal ? 'i-heroicons-book-open' : 'i-heroicons-arrow-top-right-on-square'"
            class="text-white"
            :style="{ backgroundColor: '#' + project.color }"
          >
            {{ internal ? t('Read more', 'Leer más') : t('Visit', 'Visitar') }}
          </UButton>
          <UButton
            v-if="project.repo"
            :to="project.repo"
            target="_blank"
            rel="noopener noreferrer"
            color="neutral"
            variant="outline"
            icon="i-simple-icons-github"
          >
            {{ t('Source', 'Código') }}
          </UButton>
          <div v-if="total" class="ml-auto flex items-center gap-1">
            <UButton icon="i-heroicons-chevron-left" color="neutral" variant="ghost" size="sm" :aria-label="t('Previous', 'Anterior')" @click="emit('prev')" />
            <span class="font-mono text-xs text-neutral-500">{{ (index ?? 0) + 1 }}/{{ total }}</span>
            <UButton icon="i-heroicons-chevron-right" color="neutral" variant="ghost" size="sm" :aria-label="t('Next', 'Siguiente')" @click="emit('next')" />
          </div>
        </div>
      </article>
    </Transition>
  </div>
</template>

<style scoped>
.city-card-enter-active {
  transition: opacity 0.35s ease, transform 0.55s cubic-bezier(0.22, 1.2, 0.36, 1);
}
.city-card-leave-active {
  transition: opacity 0.2s ease, transform 0.25s ease-in;
}
.city-card-enter-from {
  opacity: 0;
  transform: translateY(40px) scale(0.96);
}
.city-card-leave-to {
  opacity: 0;
  transform: translateY(20px) scale(0.98);
}
@media (min-width: 640px) {
  .city-card-enter-from {
    transform: translateX(60px) scale(0.96);
  }
  .city-card-leave-to {
    transform: translateX(40px) scale(0.98);
  }
}
.card-img {
  animation: card-zoom 8s ease-out both;
}
@keyframes card-zoom {
  from { transform: scale(1.12); }
  to { transform: scale(1); }
}
</style>

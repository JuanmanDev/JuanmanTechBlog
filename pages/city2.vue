<script setup lang="ts">
/**
 * Project street — carousel view. One avenue, one project per building
 * (my homelab closes the street); glide left/right with the arrows, keys,
 * wheel, drag or swipe. The clouds above are where each project runs.
 */
import StreetCity from '~/components/projects/city/StreetCity.vue'
import CityHud from '~/components/projects/city/CityHud.vue'
import CityCard from '~/components/projects/city/CityCard.vue'
import CityStrip from '~/components/projects/city/CityStrip.vue'
import CityLoader from '~/components/projects/city/CityLoader.vue'
import { cityBuildings, clouds, findProject } from '~/components/projects/city/cityData'
import { useCityShell } from '~/components/projects/city/useCityShell'

const { locale } = useI18n()
const loc = computed<'en' | 'es'>(() => (locale.value === 'es' ? 'es' : 'en'))
const localePath = useLocalePath()
const t = (en: string, es: string) => (loc.value === 'es' ? es : en)

const index = ref(0)
const selectedId = ref<string | null>(null)
const selected = computed(() => findProject(selectedId.value))
const current = computed(() => cityBuildings[index.value]!)
const { tod, sound, caught, breaches, toasts, onSecurity } = useCityShell(loc)
const ready = ref(false)

function go(delta: number) {
  const next = Math.min(cityBuildings.length - 1, Math.max(0, index.value + delta))
  index.value = next
  if (selectedId.value) selectedId.value = cityBuildings[next]!.id
}
function pick(id: string) {
  const i = cityBuildings.findIndex(p => p.id === id)
  if (i >= 0) {
    index.value = i
    if (selectedId.value) selectedId.value = id
  }
  else selectedId.value = id // a cloud
}
function open(id: string | null) {
  if (!id) {
    selectedId.value = null
    return
  }
  const i = cityBuildings.findIndex(p => p.id === id)
  if (i >= 0) index.value = i
  selectedId.value = id
}

function onKey(e: KeyboardEvent) {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
  if (e.key === 'ArrowRight') go(1)
  else if (e.key === 'ArrowLeft') go(-1)
  else if (e.key === 'Enter' || e.key === ' ') {
    if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement) return
    e.preventDefault()
    selectedId.value = selectedId.value ? null : current.value.id
  }
  else if (e.key === 'Escape') selectedId.value = null
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))

useSeoMeta({
  title: computed(() => t('Project Street — Juanman Tech', 'Calle de proyectos — Juanman Tech')),
  description: computed(() => t(
    'Stroll down one avenue where every building is one of my projects, carousel style — ending at my homelab.',
    'Pasea por una avenida donde cada edificio es uno de mis proyectos, estilo carrusel — hasta llegar a mi homelab.',
  )),
})

defineOgImageScreenshot({})
</script>

<template>
  <div class="relative h-dvh w-full overflow-hidden bg-[#cfe5f6] dark:bg-[#0b1226]">
    <ClientOnly>
      <StreetCity
        v-model:index="index"
        class="absolute inset-0"
        :selected-id="selectedId"
        :tod="tod"
        :sound="sound"
        :loc="loc"
        @select="open"
        @security="onSecurity"
        @ready="ready = true"
      />
    </ClientOnly>

    <!-- phones: the bottom-sheet card replaces the HUD while it is open -->
    <CityHud
      v-model:tod="tod"
      v-model:sound="sound"
      class="city-hud"
      :class="{ 'hud-under-card': !!selected }"
      :loc="loc"
      :title="t('Project Street', 'Calle de proyectos')"
      :subtitle="t('One avenue, one project per building — ending at my homelab. Glide along with the arrows, keys, wheel or a swipe.', 'Una avenida, un proyecto por edificio — hasta mi homelab. Deslízate con las flechas, el teclado, la rueda o un gesto.')"
      :caught="caught"
      :breaches="breaches"
      :toasts="toasts"
      :alt-view="{ to: localePath('/city'), label: t('Map view', 'Vista mapa'), icon: 'i-heroicons-map' }"
    >
      <button
        type="button"
        class="nav-arrow left-3 sm:left-6"
        :disabled="index === 0"
        :aria-label="t('Previous project', 'Proyecto anterior')"
        @click="go(-1)"
      >
        <UIcon name="i-heroicons-chevron-left" class="h-7 w-7" />
      </button>
      <button
        type="button"
        class="nav-arrow"
        :class="selected ? 'right-3 sm:right-[440px]' : 'right-3 sm:right-6'"
        :disabled="index === cityBuildings.length - 1"
        :aria-label="t('Next project', 'Proyecto siguiente')"
        @click="go(1)"
      >
        <UIcon name="i-heroicons-chevron-right" class="h-7 w-7" />
      </button>

      <Transition name="fade">
        <div v-if="!selected" class="absolute bottom-4 left-1/2 -translate-x-1/2">
          <CityStrip
            :items="cityBuildings"
            :extras="clouds"
            :active-id="current.id"
            :loc="loc"
            caption="feature"
            :hint="t('· Open ↵', '· Abrir ↵')"
            @pick="pick"
            @open="open"
          />
        </div>
      </Transition>
    </CityHud>

    <CityCard
      :project="selected"
      :loc="loc"
      :index="index"
      :total="cityBuildings.length"
      @close="selectedId = null"
      @prev="go(-1)"
      @next="go(1)"
      @select="open"
    />
    <CityLoader :ready="ready" :loc="loc" :title="t('Project Street', 'Calle de proyectos')" />
  </div>
</template>

<style scoped>
.nav-arrow {
  pointer-events: auto;
  position: absolute;
  top: 50%;
  margin-top: -1.625rem;
  display: flex;
  height: 3.25rem;
  width: 3.25rem;
  align-items: center;
  justify-content: center;
  border-radius: 9999px;
  background: rgb(255 255 255 / 0.85);
  color: rgb(23 23 23);
  box-shadow: 0 10px 30px -10px rgb(0 0 0 / 0.45);
  backdrop-filter: blur(8px);
  transition: transform 0.2s ease, opacity 0.2s ease, right 0.4s ease;
}
/* phones: smaller arrows next to the strip, so they never cover the building */
@media (max-width: 639px) {
  .nav-arrow {
    top: auto;
    bottom: 7.25rem;
    margin-top: 0;
    height: 2.75rem;
    width: 2.75rem;
  }
}
.nav-arrow:hover:not(:disabled) {
  transform: scale(1.1);
}
.nav-arrow:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}
:global(.dark) .nav-arrow {
  background: rgb(23 23 23 / 0.85);
  color: white;
}
.city-hud {
  transition: opacity 0.3s ease, visibility 0.3s;
}
@media (max-width: 639px) {
  .hud-under-card {
    opacity: 0;
    visibility: hidden;
  }
}
@media (prefers-reduced-motion: reduce) {
  .nav-arrow,
  .city-hud {
    transition: opacity 0.2s ease;
  }
  .nav-arrow:hover:not(:disabled) {
    transform: none;
  }
}
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.35s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>

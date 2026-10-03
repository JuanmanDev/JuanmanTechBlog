<script setup lang="ts">
/**
 * Project city — map view. Every building is a project with its own
 * animated specialty; the clouds above are where they run. Click anything
 * (or its pin, the minimap or the strip) to fly to it and read more.
 */
import GridCity from '~/components/projects/city/GridCity.vue'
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

const selectedId = ref<string | null>(null)
const selected = computed(() => findProject(selectedId.value))
const { tod, sound, caught, breaches, toasts, onSecurity } = useCityShell(loc)
const ready = ref(false)

function onSelect(id: string | null) {
  selectedId.value = id
}

useSeoMeta({
  title: computed(() => t('Project City — Juanman Tech', 'Ciudad de proyectos — Juanman Tech')),
  description: computed(() => t(
    'Explore my projects as a living 3D city: buses, vaults, smart homes, a rocket and my homelab — plus the clouds where everything runs.',
    'Explora mis proyectos como una ciudad 3D viva: autobuses, cámaras acorazadas, casas inteligentes, un cohete y mi homelab — y las nubes donde corre todo.',
  )),
})

defineOgImageScreenshot({})
</script>

<template>
  <div class="relative h-dvh w-full overflow-hidden bg-[#cfe5f6] dark:bg-[#0b1226]">
    <ClientOnly>
      <GridCity
        class="absolute inset-0"
        :selected-id="selectedId"
        :tod="tod"
        :sound="sound"
        :loc="loc"
        @select="onSelect"
        @security="onSecurity"
        @ready="ready = true"
      />
    </ClientOnly>

    <CityHud
      v-model:tod="tod"
      v-model:sound="sound"
      :loc="loc"
      :title="t('Project City', 'Ciudad de proyectos')"
      :subtitle="t('Every building is one of my projects and shows off what it does. The clouds are where they run.', 'Cada edificio es uno de mis proyectos y enseña lo que hace. Las nubes son donde corren.')"
      :caught="caught"
      :breaches="breaches"
      :toasts="toasts"
      :alt-view="{ to: localePath('/city2'), label: t('Street view', 'Vista calle'), icon: 'i-heroicons-view-columns' }"
    >
      <Transition name="fade">
        <div v-if="!selected" class="absolute bottom-4 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2">
          <p class="hidden rounded-full bg-neutral-900/70 px-3 py-1 text-[11px] font-medium text-white backdrop-blur sm:block dark:bg-white/15">
            {{ t('Click a building · drag to pan · right-drag to rotate · scroll to zoom', 'Clic en un edificio · arrastra para mover · clic derecho para girar · rueda para zoom') }}
          </p>
          <CityStrip :items="cityBuildings" :extras="clouds" :active-id="selectedId" :loc="loc" @pick="onSelect" @open="onSelect" />
        </div>
      </Transition>
    </CityHud>

    <CityCard :project="selected" :loc="loc" @close="selectedId = null" @select="onSelect" />
    <CityLoader :ready="ready" :loc="loc" :title="t('Project City', 'Ciudad de proyectos')" />
  </div>
</template>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.4s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>

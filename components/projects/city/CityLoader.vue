<script setup lang="ts">
/** Full-screen intro shown while the city is being built; fades out when ready. */
const props = defineProps<{ ready: boolean, loc: 'en' | 'es', title: string }>()
const t = (en: string, es: string) => (props.loc === 'es' ? es : en)
const tips = computed(() => [
  t('Every building is one of my projects.', 'Cada edificio es uno de mis proyectos.'),
  t('Catch robbers before they reach the vaults.', 'Atrapa a los ladrones antes de que lleguen a las cámaras.'),
  t('The clouds are where each project runs.', 'Las nubes son donde corre cada proyecto.'),
  t('Watch the buses stop at the Bus Salamanca station.', 'Mira cómo paran los buses en la estación de Bus Salamanca.'),
])
const tip = ref(0)
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  timer = setInterval(() => { tip.value = (tip.value + 1) % tips.value.length }, 1800)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <Transition name="loader">
    <div v-if="!ready" class="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-gradient-to-b from-sky-200 via-sky-100 to-emerald-100 dark:from-[#050a1a] dark:via-[#0b1226] dark:to-[#10231a]">
      <div class="flex flex-col items-center gap-5 px-6 text-center">
        <div class="skyline flex items-end gap-1.5" aria-hidden="true">
          <span v-for="(h, i) in [26, 44, 34, 60, 30, 50, 38]" :key="i" class="block w-4 rounded-t-md bg-neutral-800/80 dark:bg-white/80" :style="{ height: h + 'px', animationDelay: i * 0.08 + 's' }" />
        </div>
        <div>
          <p class="text-lg font-bold text-neutral-900 dark:text-white">{{ title }}</p>
          <p class="mt-1 text-sm text-neutral-600 dark:text-neutral-300">{{ t('Building the city…', 'Construyendo la ciudad…') }}</p>
        </div>
        <Transition name="tip" mode="out-in">
          <p :key="tip" class="max-w-xs text-xs text-neutral-500 dark:text-neutral-400">{{ tips[tip] }}</p>
        </Transition>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.skyline span {
  transform-origin: bottom;
  animation: rise 1.1s cubic-bezier(0.34, 1.56, 0.64, 1) infinite alternate;
}
@keyframes rise {
  from { transform: scaleY(0.25); }
  to { transform: scaleY(1); }
}
.loader-leave-active {
  transition: opacity 0.8s ease;
}
.loader-leave-to {
  opacity: 0;
}
.tip-enter-active,
.tip-leave-active {
  transition: opacity 0.3s ease;
}
.tip-enter-from,
.tip-leave-to {
  opacity: 0;
}
</style>

/**
 * Page-level state shared by both city views: time of day, sound,
 * robber score and toasts. Preferences are remembered per browser.
 * Sound defaults to on, but audio only starts after the first click on the
 * city (browsers block autoplay anyway).
 */
import { onMounted, ref, watch, type Ref } from 'vue'
import type { SecurityEvent } from './security'
import type { TodMode } from './stage'
import type { CityToast } from './types'

const PREF_KEY = 'city-prefs'

export function useCityShell(loc: Ref<'en' | 'es'>) {
  const tod = ref<TodMode>('auto')
  const sound = ref(true)
  const caught = ref(0)
  const breaches = ref(0)
  const toasts = ref<CityToast[]>([])
  let seq = 0

  onMounted(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PREF_KEY) ?? '{}') as { tod?: TodMode, sound?: boolean }
      if (saved.tod) tod.value = saved.tod
      if (typeof saved.sound === 'boolean') sound.value = saved.sound
    }
    catch { /* storage unavailable */ }
  })
  watch([tod, sound], ([t, s]) => {
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify({ tod: t, sound: s }))
    }
    catch { /* storage unavailable */ }
  })

  function toast(tone: CityToast['tone'], text: string, ms = 4200) {
    const id = ++seq
    toasts.value = [...toasts.value.slice(-2), { id, tone, text }]
    setTimeout(() => {
      toasts.value = toasts.value.filter(x => x.id !== id)
    }, ms)
  }

  const es = () => loc.value === 'es'
  const dropWarnings = () => {
    toasts.value = toasts.value.filter(x => x.tone !== 'warn')
  }

  function onSecurity(e: SecurityEvent) {
    switch (e.type) {
      case 'spawn':
        toast('warn', es() ? `Alguien sospechoso ronda ${e.title} — ¡haz clic en él!` : `Someone shady is sneaking to ${e.title} — click them!`, 7000)
        break
      case 'dispatch':
        dropWarnings()
        toast('info', es() ? `🚨 ¡Manos arriba! La policía va de camino a ${e.title}` : `🚨 Hands up! Police are on their way to ${e.title}`)
        break
      case 'caught':
        dropWarnings()
        caught.value++
        toast('good', es() ? `¡Detenido en ${e.title}! 🚓` : `Arrested at ${e.title}! 🚓`)
        break
      case 'breach':
        dropWarnings()
        breaches.value++
        toast('bad', es() ? `¡Alarma! Roban datos de ${e.title}` : `Alarm! Data stolen from ${e.title}`)
        break
      case 'escaped':
        toast('info', es() ? 'El ladrón escapó… la policía sigue patrullando.' : 'The robber got away… police keep patrolling.')
        break
    }
  }

  return { tod, sound, caught, breaches, toasts, toast, onSecurity }
}

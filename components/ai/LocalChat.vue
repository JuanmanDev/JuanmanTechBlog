<script setup lang="ts">
/**
 * Inline local AI chat: answers questions about this site's content
 * (projects, services, blog posts, contact) via the local /api/search
 * endpoint. 100% client-side logic — no external AI service.
 */
const { locale, t } = useI18n()
const loc = computed(() => (locale.value === 'es' ? 'es' : 'en'))

interface ChatMessage {
  role: 'user' | 'assistant'
  text: string
  links?: { label: string, url: string, external?: boolean }[]
  actions?: { label: string, event: 'schedule-call' | 'request-service' | 'open-chat' }[]
  streaming?: boolean
}

interface SearchDoc {
  type: 'project' | 'service' | 'blog' | 'contact' | 'page'
  id: string
  title: string
  subtitle: string
  content: string
  url: string
  tags: string[]
}

const messages = ref<ChatMessage[]>([])
const input = ref('')
const isThinking = ref(false)
const chatBody = ref<HTMLElement | null>(null)
const inputEl = ref<HTMLTextAreaElement | null>(null)

const emit = defineEmits<{
  (e: 'schedule-call'): void
  (e: 'request-service', serviceId?: string): void
}>()

const exampleQuestions = computed(() =>
  loc.value === 'es'
    ? ['¿Qué proyectos has hecho?', 'Hazme una web', 'Quiero un servidor MCP', '¿Cómo contacto?', '¿Qué tecnologías usas?']
    : ['What projects have you built?', 'Build me a web page', 'I need an MCP server', 'How can I contact you?', 'What tech do you use?'],
)

function pushGreeting() {
  messages.value.push({
    role: 'assistant',
    text: t('home.chat.greeting'),
  })
}

watch(locale, () => {
  messages.value = []
  pushGreeting()
})

onMounted(() => {
  pushGreeting()
})

function scrollToEnd() {
  requestAnimationFrame(() => {
    chatBody.value?.scrollTo({ top: chatBody.value.scrollHeight, behavior: 'smooth' })
  })
}

async function typeOut(text: string, links?: ChatMessage['links'], actions?: ChatMessage['actions']) {
  const msg: ChatMessage = { role: 'assistant', text: '', links, actions, streaming: true }
  messages.value.push(msg)
  scrollToEnd()
  // typewriter effect
  const words = text.split(' ')
  for (let i = 0; i < words.length; i++) {
    msg.text += (i === 0 ? '' : ' ') + words[i]
    if (i % 2 === 0) await new Promise(r => setTimeout(r, 24))
    scrollToEnd()
  }
  msg.streaming = false
}

/** Intent detection beyond plain search */
function detectIntent(q: string): { reply?: string, actions?: ChatMessage['actions'], search?: string } | null {
  const query = q.toLowerCase()
  const es = loc.value === 'es'

  const callRe = es ? /(llamada|llamar|reuni|videollam|agenda|hablar)/ : /(call|meeting|talk|zoom|meet|schedule)/
  const webRe = es ? /(pagina|página|web|sitio|landing|blog|tienda)/ : /(web ?page|website|landing|site|web app|webapp)/
  const mcpRe = /(mcp|model context protocol|agente|agent|tool server)/
  const contactRe = es ? /(contact|email|correo|linkedin|escribir)/ : /(contact|email|linkedin|reach)/

  if (callRe.test(query) && !/mcp/.test(query)) {
    return {
      reply: es
        ? 'Perfecto — puedes reservar una llamada gratuita de 30 minutos directamente desde la página de contacto. También puedo crear una sala de Google Meet al instante.'
        : 'Sure — you can book a free 30-minute call right from the contact page. I can also spawn an instant Google Meet room.',
      actions: [{ label: es ? 'Agendar llamada' : 'Schedule a call', event: 'schedule-call' }],
    }
  }
  if (mcpRe.test(query)) {
    return {
      reply: es
        ? 'Los servidores MCP son una de mis especialidades: conectan tus datos, APIs o dispositivos a agentes de IA. He construido mcp-imdb y el servidor MCP de aMule Nuxt. Cuéntame qué quieres conectar y te preparo una propuesta.'
        : 'MCP servers are one of my specialties: they connect your data, APIs or devices to AI agents. I\'ve built mcp-imdb and aMule Nuxt\'s bundled MCP server. Tell me what you want to connect and I\'ll draft a proposal.',
      actions: [{ label: es ? 'Pedir servidor MCP' : 'Request an MCP server', event: 'request-service' }],
      search: 'mcp',
    }
  }
  if (webRe.test(query)) {
    return {
      reply: es
        ? 'Las webs son mi terreno: Nuxt/Vue con SEO, rendimiento y accesibilidad top (mira Hostal Sol Zamora o Hotelier Tools). Dime qué necesitas y lo detallamos.'
        : 'Web pages are my home turf: Nuxt/Vue with top SEO, performance and accessibility (check Hostal Sol Zamora or Hotelier Tools). Tell me what you need and we\'ll scope it.',
      actions: [{ label: es ? 'Pedir una web' : 'Request a web page', event: 'request-service' }],
      search: 'web',
    }
  }
  if (contactRe.test(query)) {
    return {
      reply: es
        ? 'Puedes escribirme por email (JuanmaDeveloper+contactjuanmantech@outlook.com), LinkedIn, o usar el formulario de contacto. Respondo en menos de 48h.'
        : 'You can email me (JuanmaDeveloper+contactjuanmantech@outlook.com), ping me on LinkedIn, or use the contact form. I reply within 48h.',
      actions: [{ label: es ? 'Ir a contacto' : 'Go to contact', event: 'schedule-call' }],
    }
  }
  return null
}

async function ask(question?: string) {
  const q = (question ?? input.value).trim()
  if (!q || isThinking.value) return
  input.value = ''
  messages.value.push({ role: 'user', text: q })
  scrollToEnd()
  isThinking.value = true

  try {
    const intent = detectIntent(q)
    let answerText = ''
    let links: ChatMessage['links'] = []
    const actions: ChatMessage['actions'] = intent?.actions

    // Always run search to enrich answers with real links
    const searchResults = await $fetch<{ results: SearchDoc[] }>('/api/search', {
      params: { q, locale: loc.value },
    }).catch(() => ({ results: [] as SearchDoc[] }))

    const top = searchResults.results.slice(0, 3)
    if (intent?.reply) {
      answerText = intent.reply
      if (intent.search) {
        const extra = await $fetch<{ results: SearchDoc[] }>('/api/search', {
          params: { q: intent.search, locale: loc.value },
        }).catch(() => ({ results: [] as SearchDoc[] }))
        for (const doc of extra.results.slice(0, 2)) {
          if (!top.some(x => x.id === doc.id)) top.push(doc)
        }
      }
    }
    else if (top.length > 0) {
      const es = loc.value === 'es'
      answerText = es ? 'Esto es lo que he encontrado:' : 'Here\'s what I found:'
      for (const doc of top) {
        answerText += `\n• ${doc.title} — ${doc.subtitle}`
      }
    }
    else {
      const es = loc.value === 'es'
      answerText = es
        ? 'No tengo nada sobre eso todavía. Prueba preguntándome por proyectos (aMule Nuxt, Orca Web, MarkShield…), servicios (webs, servidores MCP, automatizaciones), el blog o cómo contactar.'
        : 'I don\'t have anything on that yet. Try asking about projects (aMule Nuxt, Orca Web, MarkShield…), services (web pages, MCP servers, automations), the blog, or how to reach me.'
    }

    links = top.map(doc => ({
      label: doc.title,
      url: doc.url,
      external: doc.type === 'project',
    }))

    await typeOut(answerText, links, actions)
  }
  finally {
    isThinking.value = false
  }
}

function runAction(action: NonNullable<ChatMessage['actions']>[number]) {
  if (action.event === 'schedule-call') emit('schedule-call')
  if (action.event === 'request-service') emit('request-service')
}

function clearChat() {
  messages.value = []
  pushGreeting()
}

function focusInput() {
  inputEl.value?.focus()
}

defineExpose({ focusInput })
</script>

<template>
  <div class="ring-1 ring-neutral-200 dark:ring-neutral-800 rounded-2xl bg-white/80 dark:bg-neutral-900/80 backdrop-blur overflow-hidden flex flex-col h-[26rem] min-h-[20rem]">
    <!-- header -->
    <div class="flex items-center gap-3 px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/80 dark:bg-neutral-900/80">
      <span class="relative flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400">
        <UIcon name="i-heroicons-sparkles" class="w-4 h-4" />
      </span>
      <div class="flex-1 min-w-0">
        <p class="text-sm font-semibold text-neutral-900 dark:text-white truncate">
          {{ $t('home.chat.title') }}
        </p>
        <p class="text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
          {{ $t('home.chat.disclaimer') }}
        </p>
      </div>
      <UButton
        icon="i-heroicons-trash"
        color="neutral"
        variant="ghost"
        size="xs"
        :aria-label="$t('home.chat.clear')"
        @click="clearChat"
      />
    </div>

    <!-- body -->
    <div ref="chatBody" class="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3">
      <div
        v-for="(msg, i) in messages"
        :key="i"
        class="flex"
        :class="msg.role === 'user' ? 'justify-end' : 'justify-start'"
      >
        <div
          class="max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line"
          :class="msg.role === 'user'
            ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900 rounded-br-sm'
            : 'bg-neutral-100 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 rounded-bl-sm'"
        >
          {{ msg.text }}<span v-if="msg.streaming" class="animate-pulse">▌</span>

          <div v-if="msg.links?.length" class="flex flex-wrap gap-1.5 mt-2">
            <a
              v-for="link in msg.links"
              :key="link.url + link.label"
              :href="link.url"
              :target="link.external ? '_blank' : '_self'"
              :rel="link.external ? 'noopener noreferrer' : undefined"
              class="text-xs px-2 py-1 rounded-full ring-1 ring-indigo-300 dark:ring-indigo-700 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950"
            >
              {{ link.label }}
            </a>
          </div>

          <div v-if="msg.actions?.length" class="flex flex-wrap gap-1.5 mt-2">
            <UButton
              v-for="action in msg.actions"
              :key="action.label"
              size="xs"
              @click="runAction(action)"
            >
              {{ action.label }}
            </UButton>
          </div>
        </div>
      </div>

      <div v-if="isThinking" class="flex items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400 px-1">
        <span class="flex gap-1">
          <span class="w-1.5 h-1.5 rounded-full bg-neutral-400 animate-bounce [animation-delay:0ms]" />
          <span class="w-1.5 h-1.5 rounded-full bg-neutral-400 animate-bounce [animation-delay:150ms]" />
          <span class="w-1.5 h-1.5 rounded-full bg-neutral-400 animate-bounce [animation-delay:300ms]" />
        </span>
        {{ $t('home.chat.thinking') }}
      </div>
    </div>

    <!-- input -->
    <div class="border-t border-neutral-200 dark:border-neutral-800 p-3 flex flex-col gap-2">
      <div v-if="messages.length <= 1" class="flex gap-1.5 overflow-x-auto pb-1">
        <button
          v-for="q in exampleQuestions"
          :key="q"
          class="text-xs whitespace-nowrap px-2.5 py-1 rounded-full ring-1 ring-neutral-300 dark:ring-neutral-700 text-neutral-600 dark:text-neutral-300 hover:ring-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors"
          @click="ask(q)"
        >
          {{ q }}
        </button>
      </div>
      <form class="flex gap-2" @submit.prevent="ask()">
        <UInput
          v-model="input"
          :placeholder="$t('home.chat.placeholder')"
          class="flex-1"
          size="md"
          autocomplete="off"
        />
        <UButton
          type="submit"
          icon="i-heroicons-paper-airplane"
          :loading="isThinking"
          :aria-label="$t('home.chat.send')"
        />
      </form>
    </div>
  </div>
</template>

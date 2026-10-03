export interface Project {
  id: string
  title: string
  subtitle: Record<string, string>
  description: Record<string, string>
  path: string
  repo?: string
  image?: string
  /** Extra live URLs captured as browser screenshots */
  screenshots?: string[]
  tags: string[]
  year?: number
  highlight?: boolean
  /** Particle-morph glyph key (components/projects/glyphs.ts) */
  glyph?: string
  /** Per-project dot color in the morph (hex, no #) */
  color?: string
  metrics?: { label: Record<string, string>, value: string }[]
}

/**
 * Curated portfolio projects.
 * Subtitles/descriptions are keyed by locale ('en' | 'es').
 */
export const projects: Project[] = [
  {
    id: 'hotelier-tools',
    title: 'Hotelier Tools',
    subtitle: {
      en: 'Hotel operations automation for Little Hotelier',
      es: 'Automatización de operaciones hoteleras para Little Hotelier',
    },
    description: {
      en: 'Tools that supercharge Little Hotelier by Siteminder: bulk invoice generation and download, mark paid reservations from external sources, error and inconsistency detection, and a new monitoring dashboard that flags incomplete reservations before guests arrive.',
      es: 'Herramientas que potencian Little Hotelier de Siteminder: generación y descarga masiva de facturas, marcado de reservas pagadas de fuentes externas, detección de errores e inconsistencias y un nuevo dashboard de monitorización que detecta reservas incompletas antes de que lleguen los huéspedes.',
    },
    path: 'https://hotelier.tools/',
    repo: 'https://github.com/JuanmanDev/hotelier-tools-web',
    image: '/image/projects/hotelier-tools.png',
    screenshots: [
      'https://dashboard.hotelier.tools/',
      'https://hotelier.tools/tools',
      'https://hotelier.tools/documentation',
    ],
    tags: ['Vue', 'Automation', 'SaaS', 'Hotels', 'Dashboard'],
    year: 2024,
    highlight: true,
    glyph: 'buildingStorefront',
    color: '2563eb',
  },
  {
    id: 'amule-nuxt',
    title: 'aMule Nuxt',
    subtitle: {
      en: 'Modern Web UI + MCP server for the aMule daemon',
      es: 'Interfaz web moderna + servidor MCP para el daemon de aMule',
    },
    description: {
      en: 'A complete rewrite of the aMule experience: native EC protocol implemented in TypeScript, scheduled searches, an in-browser AI assistant, 38 languages, PWA support and a bundled MCP server so AI agents can drive your downloads.',
      es: 'Una reinvención completa de aMule: protocolo EC nativo en TypeScript, búsquedas programadas, asistente de IA en el navegador, 38 idiomas, soporte PWA y un servidor MCP integrado para que agentes de IA gestionen tus descargas.',
    },
    path: 'https://juanmandev.github.io/amule-nuxt/',
    repo: 'https://github.com/JuanmanDev/amule-nuxt',
    image: '/image/projects/amule-nuxt.png',
    tags: ['Nuxt 4', 'TypeScript', 'MCP', 'PWA', 'WebSocket'],
    year: 2026,
    highlight: true,
    glyph: 'amule',
    color: '00dc82',
  },
  {
    id: 'orca-web',
    title: 'Orca Web',
    subtitle: {
      en: 'Self-hosted control room for your AI agent fleet',
      es: 'Sala de control self-hosted para tu flota de agentes IA',
    },
    description: {
      en: 'Self-hosted web client for the Orca agent runtime: monitor and steer your parallel agent fleet from any browser. End-to-end encrypted protocol, Docker releases on GHCR, built with Nuxt 4 + Nuxt UI.',
      es: 'Cliente web self-hosted para el runtime de agentes Orca: monitoriza y dirige tu flota de agentes paralelos desde cualquier navegador. Protocolo cifrado extremo a extremo, releases Docker en GHCR, con Nuxt 4 + Nuxt UI.',
    },
    path: 'https://github.com/JuanmanDev/orca-web',
    repo: 'https://github.com/JuanmanDev/orca-web',
    image: '/image/projects/orca-web.png',
    tags: ['Nuxt 4', 'Nuxt UI', 'E2EE', 'Docker', 'Agents'],
    year: 2026,
    highlight: true,
    glyph: 'serverStack',
    color: '8b5cf6',
  },
  {
    id: 'opencode-web',
    title: 'opencode-web',
    subtitle: {
      en: 'Self-hosted Web UI for opencode with MCP management',
      es: 'Web UI self-hosted para opencode con gestión de MCP',
    },
    description: {
      en: 'A better self-hosted web UI for opencode: chat, projects & MCP server management behind Traefik/tinyauth auth. Nuxt 4 + Nuxt UI, shipped as a container.',
      es: 'Una mejor web UI self-hosted para opencode: chat, proyectos y gestión de servidores MCP detrás de Traefik/tinyauth. Nuxt 4 + Nuxt UI, distribuida como contenedor.',
    },
    path: 'https://github.com/JuanmanDev/opencode-web',
    repo: 'https://github.com/JuanmanDev/opencode-web',
    image: '/image/projects/opencode-web.png',
    tags: ['Nuxt 4', 'MCP', 'Traefik', 'Docker'],
    year: 2026,
    highlight: true,
    glyph: 'codeBracket',
    color: '6366f1',
  },
  {
    id: 'markshield',
    title: 'MarkShield',
    subtitle: {
      en: 'Privacy-first watermarking for images & PDFs',
      es: 'Marcas de agua 100% en navegador para imágenes y PDFs',
    },
    description: {
      en: 'Client-side watermarking tool for images and PDFs with 25+ smart presets, batch export and dynamic token interpolation. Nothing ever leaves your browser. Nuxt 4, Nuxt UI and Canvas API.',
      es: 'Herramienta de marca de agua en cliente para imágenes y PDFs con más de 25 preajustes, exportación por lotes e interpolación de tokens. Todo ocurre en tu navegador. Nuxt 4, Nuxt UI y Canvas API.',
    },
    path: 'https://markshield.juanman.tech/',
    repo: 'https://github.com/JuanmanDev/markshield',
    image: '/image/projects/markshield.png',
    tags: ['Nuxt 4', 'Canvas API', 'Privacy', 'PDF'],
    year: 2026,
    highlight: true,
    glyph: 'shieldCheck',
    color: '10b981',
  },
  {
    id: 'db-secure-authenticator-web',
    title: 'Secure Authenticator',
    subtitle: {
      en: 'Web-based banking-grade authenticator',
      es: 'Autenticador web nivel banca',
    },
    description: {
      en: 'Web-based banking authenticator: single-use activation codes, PIN-sealed TOTP vault, CRONTO transaction verification and challenge/response flows. Built with Nuxt 4. An educational project, not affiliated with any bank.',
      es: 'Autenticador bancario web: códigos de activación de un solo uso, bóveda TOTP sellada con PIN, verificación de transacciones CRONTO y flujos challenge/response. Construido con Nuxt 4. Proyecto educativo, sin relación con ningún banco.',
    },
    path: 'https://github.com/JuanmanDev/db-secure-authenticator-web',
    repo: 'https://github.com/JuanmanDev/db-secure-authenticator-web',
    image: '/image/projects/db-secure-authenticator.png',
    tags: ['Nuxt 4', 'Security', 'TOTP', 'CRONTO'],
    year: 2026,
    highlight: true,
    glyph: 'codeBracket',
    color: 'f59e0b',
  },
  {
    id: 'mcp-imdb',
    title: 'MCP: IMDB',
    subtitle: {
      en: 'MCP server for movie & TV data',
      es: 'Servidor MCP de datos de cine y TV',
    },
    description: {
      en: 'Model Context Protocol server exposing IMDB data to AI agents: search titles, ratings, cast and episode guides directly from any MCP client.',
      es: 'Servidor Model Context Protocol que expone datos de IMDB a agentes IA: búsqueda de títulos, ratings, reparto y guías de episodios desde cualquier cliente MCP.',
    },
    path: 'https://github.com/JuanmanDev/mcp-imdb',
    repo: 'https://github.com/JuanmanDev/mcp-imdb',
    tags: ['Python', 'MCP', 'AI'],
    year: 2025,
    // a fork with small additions: kept for reference, not featured
    highlight: false,
    glyph: 'arrowDownTray',
    color: 'f5c518',
  },
  {
    id: 'hostal-sol-zamora',
    title: 'Hostal Sol Zamora',
    subtitle: {
      en: 'High-performance hotel site — top Lighthouse scores',
      es: 'Web hotelera de alto rendimiento — Lighthouse top',
    },
    description: {
      en: 'Hotel accommodation website optimized for speed, SEO and direct bookings with top Lighthouse scores. Built with Nuxt and Tailwind CSS.',
      es: 'Web de alojamiento hotelero optimizada para velocidad, SEO y reservas directas con puntuaciones top en Lighthouse. Creada con Nuxt y Tailwind CSS.',
    },
    path: 'https://hostalsolzamora.com/',
    image: '/image/projects/hostal-sol-zamora.png',
    tags: ['Nuxt', 'Tailwind CSS', 'SEO', 'Lighthouse'],
    year: 2026,
    glyph: 'home',
    color: 'f97316',
  },
  {
    id: 'bus-salamanca-web',
    title: 'Bus Salamanca Web',
    subtitle: {
      en: 'Real-time bus tracking map for Salamanca',
      es: 'Mapa de autobuses en tiempo real de Salamanca',
    },
    description: {
      en: 'Interactive map with real-time bus tracking and arrival times for Salamanca. Predictive time caching keeps it working even when the official API goes down.',
      es: 'Mapa interactivo con seguimiento de autobuses en tiempo real y tiempos de llegada para Salamanca. Caché predictiva para manejar los cortes de la API oficial.',
    },
    path: 'https://bussalamanca.juanman.tech/',
    repo: 'https://github.com/JuanmanDev/BusSalamancaAlexa',
    image: '/image/projects/bus-salamanca-web.png',
    tags: ['Maps', 'Real-time', 'PWA', 'Caching'],
    year: 2024,
    glyph: 'mapPin',
    color: '0ea5e9',
  },
  {
    id: 'bus-salamanca-alexa',
    title: 'Bus Salamanca Alexa Skill',
    subtitle: {
      en: 'Ask Alexa when your bus arrives',
      es: 'Pregunta a Alexa cuándo llega tu bus',
    },
    description: {
      en: 'Alexa Skill to get arrival times for Salamanca urban buses. Configure your closest stops and just ask Alexa.',
      es: 'Skill de Alexa para saber los tiempos de llegada de los autobuses urbanos de Salamanca. Configura tus paradas más cercanas y pregunta a Alexa.',
    },
    path: 'https://www.amazon.es/Juan-Manuel-B%C3%A9c-Bus-Salamanca/dp/B0F59TDK93/',
    repo: 'https://github.com/JuanmanDev/BusSalamancaAlexa',
    image: '/image/projects/bus-salamanca.png',
    tags: ['Alexa', 'TypeScript', 'Voice UX'],
    year: 2024,
    glyph: 'amazonalexa',
    color: '22d3ee',
  },
  {
    id: '720degiro',
    title: '720 DeGiro',
    subtitle: {
      en: 'Spanish tax model 720 in 5 minutes',
      es: 'Modelo 720 de Hacienda en 5 minutos',
    },
    description: {
      en: 'Generate the Spanish Model 720 for your tax declaration in 5 minutes. Export your DeGiro data, upload it, done. Guide included.',
      es: 'Genera el Modelo 720 para tu declaración en 5 minutos. Exporta tus datos de DeGiro, súbelos y listo. Guía incluida.',
    },
    path: 'https://720degiro.juanman.tech/',
    image: '/image/projects/720degiro.png',
    tags: ['Finance', 'Automation', 'Vue'],
    year: 2023,
    glyph: 'banknotes',
    color: '84cc16',
  },
  {
    id: 'aigo-smart',
    title: 'AigoSmart HA',
    subtitle: {
      en: 'Unofficial Home Assistant integration for Aigostar smart lights & devices',
      es: 'Integración no oficial de Home Assistant para luces y dispositivos Aigostar',
    },
    description: {
      en: 'Home Assistant integration (Alibaba IoT / local ALCS) for AigoSmart devices: lights with brightness, colour temperature and colour, plus plugs, heaters, fans and sensors — auto-discovered, with experimental local control.',
      es: 'Integración de Home Assistant (Alibaba IoT / ALCS local) para dispositivos AigoSmart: luces con brillo, temperatura de color y color, además de enchufes, calefactores, ventiladores y sensores — con descubrimiento automático y control local experimental.',
    },
    path: 'https://github.com/JuanmanDev/aigo-smart',
    repo: 'https://github.com/JuanmanDev/aigo-smart',
    tags: ['Python', 'Home Assistant', 'IoT', 'Smart Home'],
    year: 2026,
    glyph: 'homeassistant',
    color: '41b883',
  },
  {
    id: 'fc-smart-home-hacs',
    title: 'FC SmartHome HACS',
    subtitle: {
      en: 'Home Assistant + CLI for FC SmartHome locks',
      es: 'Home Assistant + CLI para cerraduras FC SmartHome',
    },
    description: {
      en: 'Home Assistant integration and CLI for FC SmartHome (Fingerchip / Fingercrystal) smart locks, installable via HACS.',
      es: 'Integración de Home Assistant y CLI para cerraduras FC SmartHome (Fingerchip / Fingercrystal), instalable vía HACS.',
    },
    path: 'https://github.com/JuanmanDev/fc-smart-home-hacs',
    repo: 'https://github.com/JuanmanDev/fc-smart-home-hacs',
    tags: ['Python', 'Home Assistant', 'HACS', 'IoT'],
    year: 2026,
    glyph: 'homeassistant',
    color: '4ade80',
  },
]

export const siteConfig = {
  name: 'Juanman Tech',
  url: 'https://juanman.tech',
  author: 'Juan Manuel Béc',
  github: 'https://github.com/JuanmanDev',
  email: 'JuanmaDeveloper+contactjuanmantech@outlook.com',
  linkedin: 'https://www.linkedin.com/in/jbecares/',
}

export interface ServiceRequest {
  id: string
  icon: string
  title: Record<string, string>
  description: Record<string, string>
  deliverables: Record<string, string[]>
  duration: string
}

export const services: ServiceRequest[] = [
  {
    id: 'web-app',
    icon: 'i-heroicons-globe-alt',
    title: { en: 'Web page / web app', es: 'Página web / web app' },
    description: {
      en: 'Landing pages, marketing sites and full web apps with Nuxt, Vue and modern tooling. Fast, accessible, SEO-ready.',
      es: 'Landing pages, webs corporativas y apps web completas con Nuxt, Vue y tooling moderno. Rápidas, accesibles y preparadas para SEO.',
    },
    deliverables: {
      en: ['Custom design', 'Responsive + a11y', 'SEO & analytics', 'CI/CD deploy'],
      es: ['Diseño a medida', 'Responsive + accesible', 'SEO y analítica', 'Despliegue CI/CD'],
    },
    duration: '1–4 weeks',
  },
  {
    id: 'mcp-server',
    icon: 'i-heroicons-cpu-chip',
    title: { en: 'MCP server', es: 'Servidor MCP' },
    description: {
      en: 'Custom Model Context Protocol servers that connect your data, APIs or devices to AI agents. TypeScript or Python, stdio + HTTP transports.',
      es: 'Servidores Model Context Protocol que conectan tus datos, APIs o dispositivos a agentes IA. TypeScript o Python, transporte stdio + HTTP.',
    },
    deliverables: {
      en: ['Tool + resource design', 'Auth & rate limits', 'Tests & docs', 'npm/PyPI packaging'],
      es: ['Diseño de tools y resources', 'Auth y rate limits', 'Tests y docs', 'Paquete npm/PyPI'],
    },
    duration: '1–3 weeks',
  },
  {
    id: 'automation',
    icon: 'i-heroicons-bolt',
    title: { en: 'Automation & integrations', es: 'Automatización e integraciones' },
    description: {
      en: 'Automate repetitive workflows: data pipelines, scrapers, smart-home integrations (Home Assistant), bots and scheduled jobs.',
      es: 'Automatiza flujos repetitivos: pipelines de datos, scrapers, integraciones de hogar inteligente (Home Assistant), bots y tareas programadas.',
    },
    deliverables: {
      en: ['Workflow audit', 'Custom scripts', 'Monitoring', 'Handover docs'],
      es: ['Auditoría de flujos', 'Scripts a medida', 'Monitorización', 'Documentación'],
    },
    duration: '2–10 days',
  },
]

/**
 * Repos fetched live from the GitHub API at runtime; this is the SSR-safe
 * fallback used for prerendering and API failures.
 */
export const githubFallbackRepos = [
  {
    name: 'orca-web',
    description: 'Self-hosted web client for the Orca agent runtime — monitor and steer your parallel agent fleet from any browser.',
    html_url: 'https://github.com/JuanmanDev/orca-web',
    language: 'TypeScript',
    pushed_at: '2026-09-08T20:11:09Z',
    stargazers_count: 0,
    topics: ['nuxt', 'agents', 'e2ee'] as string[] | undefined,
  },
  {
    name: 'opencode-web',
    description: 'A better self-hosted web UI for opencode — chat, projects & MCP management behind Traefik/tinyauth.',
    html_url: 'https://github.com/JuanmanDev/opencode-web',
    language: 'Vue',
    pushed_at: '2026-09-07T21:23:42Z',
    stargazers_count: 0,
    topics: ['nuxt', 'mcp', 'docker'] as string[] | undefined,
  },
  {
    name: 'amule-nuxt',
    description: 'Web UI and MCP server for the aMule daemon: Nuxt 4, native EC protocol in TypeScript, scheduled searches, in-browser AI assistant.',
    html_url: 'https://github.com/JuanmanDev/amule-nuxt',
    language: 'TypeScript',
    pushed_at: '2026-09-11T23:00:31Z',
    stargazers_count: 3,
    topics: ['nuxt', 'mcp', 'p2p'] as string[] | undefined,
  },
  {
    name: 'aigo-smart',
    description: 'Unofficial AigoSmart Home Assistant integration (Alibaba IoT / local ALCS).',
    html_url: 'https://github.com/JuanmanDev/aigo-smart',
    language: 'Python',
    pushed_at: '2026-09-11T07:04:24Z',
    stargazers_count: 0,
    topics: ['home-assistant', 'iot'] as string[] | undefined,
  },
  {
    name: 'fc-smart-home-hacs',
    description: 'Home Assistant integration + CLI for FC SmartHome (Fingerchip / Fingercrystal) smart locks.',
    html_url: 'https://github.com/JuanmanDev/fc-smart-home-hacs',
    language: 'Python',
    pushed_at: '2026-09-10T21:22:38Z',
    stargazers_count: 0,
    topics: ['home-assistant', 'hacs'] as string[] | undefined,
  },
  {
    name: 'db-secure-authenticator-web',
    description: 'Web-based banking authenticator: single-use activation codes, PIN-sealed TOTP vault, CRONTO transaction verification.',
    html_url: 'https://github.com/JuanmanDev/db-secure-authenticator-web',
    language: 'Vue',
    pushed_at: '2026-09-02T21:36:47Z',
    stargazers_count: 0,
    topics: ['security', 'totp'] as string[] | undefined,
  },
]

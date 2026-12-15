/**
 * Extra detail for the home runway carousels: what you can do with each
 * project, where it runs and which posts tell its story.
 *
 * The facts come from the city view (components/projects/city/cityData.ts),
 * copied here on purpose so the home page does not pull the city (and its big
 * glyph module) into the main bundle. The one-line `feature` is written for
 * the project itself; the city's version describes its 3D building instead.
 *
 * Keep it public-safe: no server IPs and no internals of private repos
 * (Hotelier-Tools-Core, 720degiro, midnideco-piledqrcode).
 */

export type InfraId = 'oracle' | 'vercel' | 'github' | 'aws' | 'homelab'
type L10n = Record<'en' | 'es', string>
type L10nList = Record<'en' | 'es', string[]>

export interface ProjectDetail {
  /** one-line pitch: the standout thing it does */
  feature: L10n
  /** what you can do with it */
  highlights: L10nList
  /** clouds / homelab where it is deployed */
  runsOn: InfraId[]
  /** notable services & tooling around it */
  services: string[]
  /** related blog posts, unprefixed paths (`/blog/12`); localise with localePath */
  posts?: string[]
  /** official app icon in /public/logos; `tile` puts a thin drawing on a white tile */
  logo?: { src: string, tile?: boolean }
}

export const INFRA: Record<InfraId, { label: string, icon: string }> = {
  oracle: { label: 'Oracle Cloud', icon: 'i-simple-icons-oracle' },
  vercel: { label: 'Vercel', icon: 'i-simple-icons-vercel' },
  github: { label: 'GitHub', icon: 'i-simple-icons-github' },
  aws: { label: 'AWS', icon: 'i-simple-icons-amazonwebservices' },
  homelab: { label: 'Homelab', icon: 'i-heroicons-server-stack' },
}

export const projectDetails: Record<string, ProjectDetail> = {
  'hotelier-tools': {
    feature: {
      en: 'Flags incomplete reservations before guests arrive, and turns hours of invoicing into one click.',
      es: 'Detecta reservas incompletas antes de que llegue el huésped y convierte horas de facturación en un clic.',
    },
    highlights: {
      en: ['Catalog of Little Hotelier tools, extensions and automations', 'Chrome extensions: UI Enhancer and Booking.com commission calculator', 'Userscripts: wider tables, prices in the calendar, one-click invoices', 'Bulk invoices and incomplete-reservation monitoring dashboard', 'Step-by-step docs with screenshots, in Spanish and English'],
      es: ['Catálogo de herramientas, extensiones y automatizaciones para Little Hotelier', 'Extensiones Chrome: UI Enhancer y calculadora de comisiones de Booking.com', 'Userscripts: tablas anchas, precios en el calendario, facturas en un clic', 'Facturas masivas y panel que vigila reservas incompletas', 'Documentación paso a paso con capturas, en español e inglés'],
    },
    runsOn: ['vercel'],
    services: ['Nuxt', 'Tampermonkey', 'Umami'],
    posts: ['/blog/15'],
    logo: { src: '/logos/hotelier-tools.svg' },
  },
  'amule-nuxt': {
    feature: {
      en: 'Let AI agents drive your downloads: 19 MCP tools on top of a native aMule EC protocol client.',
      es: 'Deja que agentes IA gestionen tus descargas: 19 herramientas MCP sobre un cliente nativo del protocolo EC de aMule.',
    },
    highlights: {
      en: ['Full aMule control: downloads, uploads, shared files, servers, Kad', 'Autonomous searches re-run every 5 minutes, deduplicated', 'Built-in MCP server with 19 tools for AI agents', 'In-browser WebGPU AI assistant, or Ollama / OpenAI API', 'Web Push notifications, 38 languages, opens ed2k: and magnet: links'],
      es: ['Control total de aMule: descargas, subidas, compartidos, servidores, Kad', 'Búsquedas autónomas cada 5 minutos, sin duplicados', 'Servidor MCP integrado con 19 herramientas para agentes IA', 'Asistente IA WebGPU en el navegador, u Ollama / API OpenAI', 'Notificaciones Web Push, 38 idiomas, abre enlaces ed2k: y magnet:'],
    },
    runsOn: ['github'],
    services: ['Docker', 'GHCR', 'GitHub Pages demo'],
    logo: { src: '/logos/amule-nuxt.svg' },
  },
  'orca-web': {
    feature: {
      en: 'Steer a whole fleet of coding agents from any browser, end-to-end encrypted.',
      es: 'Dirige toda una flota de agentes de código desde cualquier navegador, con cifrado extremo a extremo.',
    },
    highlights: {
      en: ['Pair with an Orca host by pasting an orca:// code', 'End-to-end encrypted WebSocket (X25519 + XSalsa20-Poly1305)', 'Worktree fleet dashboard with live agent status', 'Agent terminals in the browser: Claude, Codex, Gemini', 'Rate limits, host CPU/RAM and active agents at a glance'],
      es: ['Empareja con un host Orca pegando un código orca://', 'WebSocket cifrado extremo a extremo (X25519 + XSalsa20-Poly1305)', 'Panel de la flota de worktrees con estado de agentes en vivo', 'Terminales de agentes en el navegador: Claude, Codex, Gemini', 'Límites de uso, CPU/RAM del host y agentes activos de un vistazo'],
    },
    runsOn: ['github'],
    services: ['Docker', 'GHCR', 'xterm.js'],
    logo: { src: '/logos/orca-web.svg' },
  },
  'opencode-web': {
    feature: {
      en: 'Chat with opencode from any device and manage MCP servers per project.',
      es: 'Chatea con opencode desde cualquier dispositivo y gestiona servidores MCP por proyecto.',
    },
    highlights: {
      en: ['Live streaming chat with tool calls, thinking, tokens and cost', 'Model, think-level and agent pickers across providers', 'Per-project MCP manager with MCP Apps in sandboxed iframes', 'REST API, MCP endpoint and WebMCP to automate opencode', 'Works behind Traefik + tinyauth, mobile-friendly'],
      es: ['Chat en streaming con herramientas, razonamiento, tokens y coste', 'Selector de modelo, nivel de razonamiento y agente', 'Gestor MCP por proyecto con MCP Apps en iframes aislados', 'API REST, endpoint MCP y WebMCP para automatizar opencode', 'Funciona tras Traefik + tinyauth, pensado para móvil'],
    },
    runsOn: ['github'],
    services: ['Docker', 'GHCR', 'Traefik', 'tinyauth'],
    logo: { src: '/logos/opencode-web.svg' },
  },
  'markshield': {
    feature: {
      en: 'Watermark a whole batch of images or PDFs without uploading a single byte.',
      es: 'Pon marca de agua a un lote de imágenes o PDFs sin subir ni un byte.',
    },
    highlights: {
      en: ['Watermark many images or PDFs entirely in your browser', 'Gradient, tiled, rotated, boxed and multiline text marks', '25+ presets with tokens like {business}, {month_name}, {date}', 'Export PNG, JPG, WebP, AVIF, TIFF or PDF — in batch', '50-step undo/redo and saved presets'],
      es: ['Marca de agua en muchas imágenes o PDFs, todo en tu navegador', 'Marcas con degradado, en mosaico, rotadas, con caja o multilínea', '25+ preajustes con tokens como {business}, {month_name}, {date}', 'Exporta PNG, JPG, WebP, AVIF, TIFF o PDF — por lotes', 'Deshacer/rehacer de 50 pasos y preajustes guardados'],
    },
    runsOn: ['vercel'],
    services: ['Canvas API'],
    logo: { src: '/logos/markshield.svg' },
  },
  'hostal-sol-zamora': {
    feature: {
      en: 'A family hostal site built to score 100 in Lighthouse and win direct bookings.',
      es: 'La web de un hostal familiar pensada para sacar 100 en Lighthouse y ganar reservas directas.',
    },
    highlights: {
      en: ['Spanish/English site for a family hostal in Zamora since 1975', 'Room galleries mixing photos and YouTube Shorts', 'Interactive 3D discount card that promotes direct booking', 'SEO: sitemap, llms.txt, AVIF/WebP responsive images', 'Old WordPress URLs redirected, per-section analytics'],
      es: ['Web en español/inglés de un hostal familiar en Zamora desde 1975', 'Galerías de habitaciones con fotos y YouTube Shorts', 'Tarjeta 3D de descuento que impulsa la reserva directa', 'SEO: sitemap, llms.txt, imágenes AVIF/WebP responsive', 'URLs de WordPress redirigidas y analítica por sección'],
    },
    runsOn: ['oracle', 'github'],
    services: ['Docker', 'Traefik', 'Umami'],
    // the Oracle Cloud free ARM machine it is served from
    posts: ['/blog/19'],
    logo: { src: '/logos/hostal-sol-zamora.svg', tile: true },
  },
  'bus-salamanca-web': {
    feature: {
      en: 'Watch every bus move live, and keep getting arrival times even when the city API is down.',
      es: 'Ve cada bus moverse en directo y sigue recibiendo tiempos de llegada aunque caiga la API municipal.',
    },
    highlights: {
      en: ['Live map with moving buses (MapLibre + OpenFreeMap)', 'Stops, lines, arrival times and a route planner', 'Arrival notifications and offline PWA', 'Public MCP server: arrivals, stop search, lines', 'Predictive caching keeps it working if the city API fails'],
      es: ['Mapa en vivo con buses en movimiento (MapLibre + OpenFreeMap)', 'Paradas, líneas, tiempos de llegada y planificador de rutas', 'Avisos de llegada y PWA sin conexión', 'Servidor MCP público: llegadas, paradas, líneas', 'Caché predictiva: sigue funcionando si cae la API municipal'],
    },
    runsOn: ['oracle', 'github'],
    services: ['Docker', 'Traefik', 'Watchtower', 'SIRI'],
    posts: ['/blog/18', '/blog/12', '/blog/13'],
    logo: { src: '/logos/bus-salamanca-web.svg' },
  },
  'bus-salamanca-alexa': {
    feature: {
      en: '“Alexa, abre Bus Salamanca” — your next bus, without touching your phone.',
      es: '“Alexa, abre Bus Salamanca” — tu próximo bus sin tocar el móvil.',
    },
    highlights: {
      en: ['“Alexa, abre Bus Salamanca” — next arrivals by voice', 'Remembers each user’s favourite stop', 'Alexa+ ready, Echo Show visuals (APL), 13 languages', 'OpenAPI REST actions for assistants', 'Moved from AWS Lambda to a Docker host on Oracle Cloud'],
      es: ['“Alexa, abre Bus Salamanca” — próximas llegadas por voz', 'Recuerda la parada favorita de cada usuario', 'Preparada para Alexa+, pantallas Echo Show (APL), 13 idiomas', 'Acciones REST OpenAPI para asistentes', 'Migrada de AWS Lambda a Docker en Oracle Cloud'],
    },
    runsOn: ['oracle', 'aws'],
    services: ['Alexa Skills Kit', 'SQLite', 'Docker'],
    posts: ['/blog/12', '/blog/13', '/blog/18'],
    logo: { src: '/logos/bus-salamanca-alexa.png' },
  },
  '720degiro': {
    feature: {
      en: 'From a DeGiro CSV to a ready-to-file Model 720 in about five minutes.',
      es: 'De un CSV de DeGiro a un Modelo 720 listo para presentar en unos cinco minutos.',
    },
    highlights: {
      en: ['Upload your DeGiro portfolio CSV (31 December)', 'Generates the Modelo 720 file for the Spanish Tax Agency', 'First filing or follow-up from last year’s 720 (beta)', 'Warns when you are under the 50,000 € threshold', 'Guided in Spanish/English, with a video guide'],
      es: ['Sube el CSV de tu cartera de DeGiro (31 de diciembre)', 'Genera el fichero del Modelo 720 para la AEAT', 'Primera declaración o sucesivas desde el 720 anterior (beta)', 'Avisa si estás por debajo de los 50.000 €', 'Guiado en español/inglés, con vídeo tutorial'],
    },
    runsOn: ['vercel'],
    services: ['Supabase', 'Stripe', 'Sentry', 'Resend'],
    posts: ['/blog/5'],
    logo: { src: '/logos/720degiro.png' },
  },
  'aigo-smart': {
    feature: {
      en: 'AigoSmart lights, plugs and climate devices in Home Assistant, discovered from the account you already have.',
      es: 'Luces, enchufes y clima AigoSmart en Home Assistant, descubiertos desde la cuenta que ya tienes.',
    },
    highlights: {
      en: ['Lights with on/off, brightness, colour temperature and colour', 'Plugs, heaters, fans, kettles and sensors on the same integration', 'Sign in with an AigoSmart account and devices are discovered', 'Add a device over Bluetooth through an ESPHome proxy', 'Experimental local LAN control (ALCS) plus a Python CLI'],
      es: ['Luces con encendido, brillo, temperatura de color y color', 'Enchufes, calefactores, ventiladores, hervidores y sensores en la misma integración', 'Entras con tu cuenta AigoSmart y los dispositivos se descubren', 'Añades un dispositivo por Bluetooth con un proxy ESPHome', 'Control local experimental en la LAN (ALCS) y una CLI en Python'],
    },
    runsOn: ['homelab'],
    services: ['Home Assistant', 'HACS', 'ESPHome'],
    logo: { src: '/logos/aigo-smart.svg' },
  },
  'fc-smart-home-hacs': {
    feature: {
      en: 'Unlock an FC SmartHome lock from Home Assistant, Bluetooth first and cloud as fallback.',
      es: 'Abre una cerradura FC SmartHome desde Home Assistant, primero por Bluetooth y con la nube de respaldo.',
    },
    highlights: {
      en: ['Lock, unlock and hold the latch open from Home Assistant', 'Bluetooth via an ESPHome proxy, with a cloud fallback', 'Battery, door, tamper and motor-error sensors', 'Who unlocked, and how: events, last user and an access log', 'Passcodes, fingerprints, child lock and doorbell detection, plus a CLI'],
      es: ['Cierra, abre y deja el pestillo abierto desde Home Assistant', 'Bluetooth con un proxy ESPHome y la nube como respaldo', 'Sensores de batería, puerta, manipulación y error de motor', 'Quién abrió y cómo: eventos, último usuario e historial', 'Códigos, huellas, bloqueo infantil y timbre, más una CLI'],
    },
    runsOn: ['homelab'],
    services: ['Home Assistant', 'HACS', 'ESPHome'],
    logo: { src: '/logos/fc-smart-home.svg' },
  },
}

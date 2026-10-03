/**
 * City-view metadata.
 * Portfolio copy comes from data/projects.ts; this file adds how every project
 * is *built* in the city (architecture, height, animated specialty), what you
 * can do with it (highlights) and where it runs (cloud district).
 * It also defines a few extra GitHub projects, the homelab and the clouds.
 */
import { projects } from '~/data/projects'
import { glyphs } from '../glyphs'

export type ArchStyle = 'tower' | 'blocky' | 'stepped' | 'dome' | 'factory' | 'house' | 'store' | 'antenna' | 'bank' | 'phone' | 'cloud'

export type Specialty =
  | 'hotel' // rooftop pool, helipad with a landing helicopter, bellhop + luggage
  | 'p2p' // data packets flying between buildings, a mule at the door
  | 'agents' // radar dish + a fleet of drones orbiting
  | 'terminal' // giant facade screen with live scrolling code
  | 'watermark' // rooftop billboard generating images, stamped with a watermark
  | 'vault' // vault door, CRONTO mosaic + phone scanner, TOTP, laser fence
  | 'lighthouse' // rooftop lighthouse with sweeping beam (Lighthouse 100)
  | 'bus' // arrivals board, bus stop, buses with live pins
  | 'voice' // smart speaker on the roof emitting sound rings
  | 'finance' // ticker strip + coins popping out of the chimney
  | 'lights' // RGB smart lights changing scenes over the whole building
  | 'halock' // smart lock driven from a Home Assistant dashboard
  | 'rom' // phone-shaped tower booting Android
  | 'homelab' // my home: server rack, laptop server, docker containers
  | 'cloud' // floating cloud provider

export type InfraId = 'oracle' | 'vercel' | 'github' | 'aws' | 'homelab'
export type Loc = 'en' | 'es'
type L10n = Record<Loc, string>
type L10nList = Record<Loc, string[]>

export interface CityProject {
  id: string
  kind: 'project' | 'home' | 'cloud'
  title: string
  subtitle: L10n
  description: L10n
  feature: L10n
  highlights: L10nList
  /** clouds / homelab where it is deployed */
  runsOn: InfraId[]
  /** notable services & tooling around it */
  services: string[]
  path?: string
  repo?: string
  image?: string
  tags: string[]
  year?: number
  color: string
  accent: string
  style: ArchStyle
  height: number
  glyph: string[]
  specialty: Specialty
  secure: boolean
}

const G = glyphs as Record<string, string[]>
const glyph = (k: string) => G[k] ?? G.cube ?? []

interface CityOverride {
  /** display overrides (when the portfolio copy doesn't fit the city) */
  title?: string
  subtitle?: L10n
  description?: L10n
  style: ArchStyle
  height: number
  specialty: Specialty
  accent: string
  secure?: boolean
  feature: L10n
  highlights: L10nList
  runsOn: InfraId[]
  services?: string[]
}

const overrides: Record<string, CityOverride> = {
  'hotelier-tools': {
    style: 'tower', height: 5.2, specialty: 'hotel', accent: '93c5fd', secure: true,
    feature: {
      en: 'A hotel tower: rooftop pool, helipad and a bellhop wheeling luggage — every booking checked before guests arrive.',
      es: 'Una torre hotelera: piscina en la azotea, helipuerto y un botones con maletas — cada reserva revisada antes de que llegue el huésped.',
    },
    highlights: {
      en: ['Catalog of Little Hotelier tools, extensions and automations', 'Chrome extensions: UI Enhancer and Booking.com commission calculator', 'Userscripts: wider tables, prices in the calendar, one-click invoices', 'Bulk invoices and incomplete-reservation monitoring dashboard', 'Step-by-step docs with screenshots, in Spanish and English'],
      es: ['Catálogo de herramientas, extensiones y automatizaciones para Little Hotelier', 'Extensiones Chrome: UI Enhancer y calculadora de comisiones de Booking.com', 'Userscripts: tablas anchas, precios en el calendario, facturas en un clic', 'Facturas masivas y panel que vigila reservas incompletas', 'Documentación paso a paso con capturas, en español e inglés'],
    },
    runsOn: ['vercel'],
    services: ['Nuxt', 'Tampermonkey', 'Umami'],
  },
  'amule-nuxt': {
    style: 'stepped', height: 3.2, specialty: 'p2p', accent: 'a7f3d0',
    feature: {
      en: 'Glowing data packets hop peer-to-peer between rooftops, and a mule guards the door.',
      es: 'Paquetes de datos saltan de azotea en azotea en P2P, y una mula guarda la puerta.',
    },
    highlights: {
      en: ['Full aMule control: downloads, uploads, shared files, servers, Kad', 'Autonomous searches re-run every 5 minutes, deduplicated', 'Built-in MCP server with 19 tools for AI agents', 'In-browser WebGPU AI assistant, or Ollama / OpenAI API', 'Web Push notifications, 38 languages, opens ed2k: and magnet: links'],
      es: ['Control total de aMule: descargas, subidas, compartidos, servidores, Kad', 'Búsquedas autónomas cada 5 minutos, sin duplicados', 'Servidor MCP integrado con 19 herramientas para agentes IA', 'Asistente IA WebGPU en el navegador, u Ollama / API OpenAI', 'Notificaciones Web Push, 38 idiomas, abre enlaces ed2k: y magnet:'],
    },
    runsOn: ['github'],
    services: ['Docker', 'GHCR', 'GitHub Pages demo'],
  },
  'orca-web': {
    style: 'antenna', height: 3.6, specialty: 'agents', accent: 'ddd6fe', secure: true,
    feature: {
      en: 'Mission control: a radar sweeps while a fleet of agent drones orbits the tower.',
      es: 'Centro de control: un radar gira mientras una flota de drones-agente orbita la torre.',
    },
    highlights: {
      en: ['Pair with an Orca host by pasting an orca:// code', 'End-to-end encrypted WebSocket (X25519 + XSalsa20-Poly1305)', 'Worktree fleet dashboard with live agent status', 'Agent terminals in the browser: Claude, Codex, Gemini', 'Rate limits, host CPU/RAM and active agents at a glance'],
      es: ['Empareja con un host Orca pegando un código orca://', 'WebSocket cifrado extremo a extremo (X25519 + XSalsa20-Poly1305)', 'Panel de la flota de worktrees con estado de agentes en vivo', 'Terminales de agentes en el navegador: Claude, Codex, Gemini', 'Límites de uso, CPU/RAM del host y agentes activos de un vistazo'],
    },
    runsOn: ['github'],
    services: ['Docker', 'GHCR', 'xterm.js'],
  },
  'opencode-web': {
    style: 'blocky', height: 3.0, specialty: 'terminal', accent: 'c7d2fe', secure: true,
    feature: {
      en: 'The whole facade is a terminal streaming live code.',
      es: 'Toda la fachada es un terminal emitiendo código en directo.',
    },
    highlights: {
      en: ['Live streaming chat with tool calls, thinking, tokens and cost', 'Model, think-level and agent pickers across providers', 'Per-project MCP manager with MCP Apps in sandboxed iframes', 'REST API, MCP endpoint and WebMCP to automate opencode', 'Works behind Traefik + tinyauth, mobile-friendly'],
      es: ['Chat en streaming con herramientas, razonamiento, tokens y coste', 'Selector de modelo, nivel de razonamiento y agente', 'Gestor MCP por proyecto con MCP Apps en iframes aislados', 'API REST, endpoint MCP y WebMCP para automatizar opencode', 'Funciona tras Traefik + tinyauth, pensado para móvil'],
    },
    runsOn: ['github'],
    services: ['Docker', 'GHCR', 'Traefik', 'tinyauth'],
  },
  'markshield': {
    style: 'dome', height: 2.4, specialty: 'watermark', accent: 'a7f3d0', secure: true,
    feature: {
      en: 'The rooftop billboard generates new images and stamps each one with a watermark — all in-browser.',
      es: 'La valla de la azotea genera imágenes nuevas y les estampa una marca de agua — todo en el navegador.',
    },
    highlights: {
      en: ['Watermark many images or PDFs entirely in your browser', 'Gradient, tiled, rotated, boxed and multiline text marks', '25+ presets with tokens like {business}, {month_name}, {date}', 'Export PNG, JPG, WebP, AVIF, TIFF or PDF — in batch', '50-step undo/redo and saved presets'],
      es: ['Marca de agua en muchas imágenes o PDFs, todo en tu navegador', 'Marcas con degradado, en mosaico, rotadas, con caja o multilínea', '25+ preajustes con tokens como {business}, {month_name}, {date}', 'Exporta PNG, JPG, WebP, AVIF, TIFF o PDF — por lotes', 'Deshacer/rehacer de 50 pasos y preajustes guardados'],
    },
    runsOn: ['vercel'],
    services: ['Canvas API'],
  },
  'db-secure-authenticator-web': {
    title: 'Secure Authenticator',
    subtitle: { en: 'Web authenticator study: TOTP vault, CRONTO, challenge/response', es: 'Estudio de autenticador web: bóveda TOTP, CRONTO, reto/respuesta' },
    description: {
      en: 'An educational re-creation of how a banking-grade mobile authenticator works, as a web app: single-use activation, a PIN-sealed TOTP vault, CRONTO transaction signing and challenge/response — with a demo portal to try it end to end. Not affiliated with any bank; no real money moves.',
      es: 'Una recreación educativa de cómo funciona un autenticador móvil de nivel bancario, como web app: activación de un solo uso, bóveda TOTP sellada con PIN, firma de transacciones CRONTO y reto/respuesta — con un portal de demo para probarlo de principio a fin. Sin relación con ningún banco; no mueve dinero real.',
    },
    style: 'bank', height: 2.6, specialty: 'vault', accent: 'fde68a', secure: true,
    feature: {
      en: 'A vault with a CRONTO mosaic, a phone scanning it and a rotating TOTP code. Robbers love it — catch them!',
      es: 'Una cámara acorazada con mosaico CRONTO, un móvil que lo escanea y un código TOTP rotatorio. A los ladrones les encanta — ¡atrápalos!',
    },
    highlights: {
      en: ['Activate a device with a single-use 8-digit code', 'PIN-sealed vault (PBKDF2 + AES-256-GCM) guards the TOTP seed', 'Rotating 30-second TOTP codes (RFC 6238)', 'Approve transfers by matching a CRONTO pattern + 4-digit number', 'Answer sign-in challenges with OCRA-style responses — demo bank portal included'],
      es: ['Activa un dispositivo con un código de un solo uso de 8 dígitos', 'Bóveda sellada con PIN (PBKDF2 + AES-256-GCM) para la semilla TOTP', 'Códigos TOTP de 30 segundos (RFC 6238)', 'Aprueba transferencias con un patrón CRONTO + número de 4 dígitos', 'Responde retos de acceso estilo OCRA — incluye portal bancario de demo'],
    },
    runsOn: ['homelab'],
    services: ['WebCrypto', 'Nitro', 'SSE push', 'HACS'],
  },
  'hostal-sol-zamora': {
    style: 'house', height: 1.9, specialty: 'lighthouse', accent: 'fed7aa',
    feature: {
      en: 'A cosy hostal with a lighthouse next door — because it scores 100 in Lighthouse.',
      es: 'Un hostal acogedor con un faro al lado — porque saca 100 en Lighthouse.',
    },
    highlights: {
      en: ['Spanish/English site for a family hostal in Zamora since 1975', 'Room galleries mixing photos and YouTube Shorts', 'Interactive 3D discount card that promotes direct booking', 'SEO: sitemap, llms.txt, AVIF/WebP responsive images', 'Old WordPress URLs redirected, per-section analytics'],
      es: ['Web en español/inglés de un hostal familiar en Zamora desde 1975', 'Galerías de habitaciones con fotos y YouTube Shorts', 'Tarjeta 3D de descuento que impulsa la reserva directa', 'SEO: sitemap, llms.txt, imágenes AVIF/WebP responsive', 'URLs de WordPress redirigidas y analítica por sección'],
    },
    runsOn: ['oracle', 'github'],
    services: ['Docker', 'Traefik', 'Umami'],
  },
  'bus-salamanca-web': {
    style: 'store', height: 2.1, specialty: 'bus', accent: 'bae6fd',
    feature: {
      en: 'Bus station with a live arrivals board. Buses stop here — select it to see every bus tracked on the map.',
      es: 'Estación con panel de llegadas en directo. Los buses paran aquí — selecciónala para ver cada bus en el mapa.',
    },
    highlights: {
      en: ['Live map with moving buses (MapLibre + OpenFreeMap)', 'Stops, lines, arrival times and a route planner', 'Arrival notifications and offline PWA', 'Public MCP server: arrivals, stop search, lines', 'Predictive caching keeps it working if the city API fails'],
      es: ['Mapa en vivo con buses en movimiento (MapLibre + OpenFreeMap)', 'Paradas, líneas, tiempos de llegada y planificador de rutas', 'Avisos de llegada y PWA sin conexión', 'Servidor MCP público: llegadas, paradas, líneas', 'Caché predictiva: sigue funcionando si cae la API municipal'],
    },
    runsOn: ['oracle', 'github'],
    services: ['Docker', 'Traefik', 'Watchtower', 'SIRI'],
  },
  'bus-salamanca-alexa': {
    style: 'store', height: 1.7, specialty: 'voice', accent: 'cffafe',
    feature: {
      en: 'A smart speaker on the roof answers “when is my bus?” every time a bus pulls into its stop.',
      es: 'Un altavoz inteligente en la azotea responde “¿cuándo llega mi bus?” cada vez que un bus entra en su parada.',
    },
    highlights: {
      en: ['“Alexa, abre Bus Salamanca” — next arrivals by voice', 'Remembers each user’s favourite stop', 'Alexa+ ready, Echo Show visuals (APL), 13 languages', 'OpenAPI REST actions for assistants', 'Moved from AWS Lambda to a Docker host on Oracle Cloud'],
      es: ['“Alexa, abre Bus Salamanca” — próximas llegadas por voz', 'Recuerda la parada favorita de cada usuario', 'Preparada para Alexa+, pantallas Echo Show (APL), 13 idiomas', 'Acciones REST OpenAPI para asistentes', 'Migrada de AWS Lambda a Docker en Oracle Cloud'],
    },
    runsOn: ['oracle', 'aws'],
    services: ['Alexa Skills Kit', 'SQLite', 'Docker'],
  },
  '720degiro': {
    style: 'factory', height: 2.2, specialty: 'finance', accent: 'd9f99d',
    feature: {
      en: 'A tax factory: DeGiro data goes in, Model 720 comes out — coins included.',
      es: 'Una fábrica de impuestos: entran datos de DeGiro, sale el Modelo 720 — monedas incluidas.',
    },
    highlights: {
      en: ['Upload your DeGiro portfolio CSV (31 December)', 'Generates the Modelo 720 file for the Spanish Tax Agency', 'First filing or follow-up from last year’s 720 (beta)', 'Warns when you are under the 50,000 € threshold', 'Guided in Spanish/English, with a video guide'],
      es: ['Sube el CSV de tu cartera de DeGiro (31 de diciembre)', 'Genera el fichero del Modelo 720 para la AEAT', 'Primera declaración o sucesivas desde el 720 anterior (beta)', 'Avisa si estás por debajo de los 50.000 €', 'Guiado en español/inglés, con vídeo tutorial'],
    },
    runsOn: ['vercel'],
    services: ['Supabase', 'Stripe', 'Sentry', 'Resend'],
  },
  'aigo-smart': {
    style: 'house', height: 1.6, specialty: 'lights', accent: 'b9f6d4', secure: true,
    feature: {
      en: 'The whole house is lit by Aigostar smart lights switching scenes, colours and brightness — straight from Home Assistant.',
      es: 'Toda la casa se ilumina con luces Aigostar que cambian de escena, color y brillo — directo desde Home Assistant.',
    },
    highlights: {
      en: ['Control Aigostar lights: on/off, brightness, colour temperature, colour', 'Also plugs, heaters/AC, fans, kettles and sensors', 'Sign in with your AigoSmart account — devices auto-discovered', 'Add new devices via Bluetooth (ESPHome proxy)', 'Experimental local LAN control (ALCS) + Python CLI'],
      es: ['Controla luces Aigostar: encendido, brillo, temperatura de color, color', 'También enchufes, calefactores/AC, ventiladores, hervidores y sensores', 'Inicia sesión con tu cuenta AigoSmart — descubrimiento automático', 'Añade dispositivos por Bluetooth (proxy ESPHome)', 'Control local experimental en LAN (ALCS) + CLI en Python'],
    },
    runsOn: ['homelab'],
    services: ['Home Assistant', 'HACS', 'ESPHome'],
  },
  'fc-smart-home-hacs': {
    style: 'house', height: 1.5, specialty: 'halock', accent: 'bbf7d0', secure: true,
    feature: {
      en: 'Home Assistant drives this front door: tap “Unlock” on the dashboard, the signal flies to the lock and the door opens.',
      es: 'Home Assistant controla esta puerta: pulsa “Abrir” en el panel, la señal vuela hasta la cerradura y la puerta se abre.',
    },
    highlights: {
      en: ['Lock, unlock and hold-open latch from Home Assistant', 'Bluetooth first via ESPHome proxy, cloud fallback', 'Battery, door, tamper, low-battery and motor-error sensors', 'Who unlocked and how: events, last user, access log', 'Manage passcodes and fingerprints, child lock, doorbell detection'],
      es: ['Cierra, abre y deja el pestillo abierto desde Home Assistant', 'Bluetooth primero vía proxy ESPHome, nube de respaldo', 'Sensores de batería, puerta, manipulación y error de motor', 'Quién abrió y cómo: eventos, último usuario, historial', 'Gestiona códigos y huellas, bloqueo infantil y timbre'],
    },
    runsOn: ['homelab'],
    services: ['Home Assistant', 'HACS', 'ESPHome', 'fcctl CLI'],
  },
}

/** extra GitHub projects that only live in the city */
const extras: CityProject[] = [
  {
    id: 'evolutionx-cupid', kind: 'project', title: 'Evolution X · Xiaomi 12',
    subtitle: { en: 'Unofficial Android 17 ROM for Xiaomi 12 (cupid)', es: 'ROM Android 17 no oficial para Xiaomi 12 (cupid)' },
    description: {
      en: 'Evolution X 17 built for the Xiaomi 12 with device fixes: root or no-root builds, restored call echo cancellation and a proper camera study.',
      es: 'Evolution X 17 compilada para el Xiaomi 12 con arreglos del dispositivo: versiones con o sin root, cancelación de eco restaurada y un estudio de la cámara.',
    },
    feature: {
      en: 'A phone-shaped tower boots Android on its screen while its four camera lenses light up one by one.',
      es: 'Una torre con forma de móvil arranca Android en su pantalla mientras sus cuatro lentes se iluminan una a una.',
    },
    highlights: {
      en: ['Android 17 ROM for Xiaomi 12, releases v1–v5', 'Root builds with KernelSU-Next, or no-root', 'Fixed audio calibration: call echo cancellation is back', '15-step notification volume with a gentler curve', 'Per-lens camera guide + Cam50Test app for real 50 MP stills'],
      es: ['ROM Android 17 para Xiaomi 12, versiones v1–v5', 'Versiones con root (KernelSU-Next) o sin root', 'Calibración de audio arreglada: vuelve la cancelación de eco', 'Volumen de notificaciones en 15 pasos con curva suave', 'Guía por lente + app Cam50Test para fotos reales de 50 MP'],
    },
    runsOn: ['github'], services: ['Shell', 'KernelSU'],
    path: 'https://github.com/JuanmanDev/evolutionx-cupid/releases', repo: 'https://github.com/JuanmanDev/evolutionx-cupid',
    tags: ['Android', 'ROM', 'KernelSU'], year: 2026, color: '7c3aed', accent: 'ddd6fe',
    style: 'phone', height: 3.6, glyph: glyph('android'), specialty: 'rom', secure: false,
  },
]

/** my home: the homelab behind many of these projects */
export const homelab: CityProject = {
  id: 'homelab', kind: 'home', title: 'Juanman’s Homelab',
  subtitle: { en: 'An old laptop, Proxmox and a yard full of containers', es: 'Un portátil viejo, Proxmox y un patio lleno de contenedores' },
  description: {
    en: 'My home server is a rescued old laptop running Proxmox, with Docker stacks in an LXC container and an extra 750 GB HDD. It runs the smart home and the self-hosted apps; public sites live on an Oracle Cloud ARM machine.',
    es: 'Mi servidor en casa es un portátil viejo rescatado con Proxmox, stacks de Docker en un contenedor LXC y un HDD extra de 750 GB. Ejecuta la casa inteligente y las apps self-hosted; las webs públicas viven en una máquina ARM de Oracle Cloud.',
  },
  feature: {
    en: 'The garage is a server room: a laptop blinking in the rack, and a crane stacking Docker containers in the yard.',
    es: 'El garaje es una sala de servidores: un portátil parpadeando en el rack y una grúa apilando contenedores Docker en el patio.',
  },
  highlights: {
    en: ['Proxmox on a rescued laptop, Docker stacks in LXC', 'Home Assistant + ESPHome: blinds, doorbell, locks, lights', 'Frigate cameras, n8n automations, Jellyfin media', 'WAHA: WhatsApp group → channel forwarding with n8n', 'CI builds multi-arch images to GHCR; Watchtower updates them'],
    es: ['Proxmox en un portátil rescatado, stacks Docker en LXC', 'Home Assistant + ESPHome: persianas, timbre, cerraduras, luces', 'Cámaras Frigate, automatizaciones n8n, multimedia Jellyfin', 'WAHA: reenvío de grupo de WhatsApp a canal con n8n', 'CI publica imágenes multi-arch en GHCR; Watchtower las actualiza'],
  },
  runsOn: [], services: ['Proxmox', 'Docker', 'Home Assistant', 'ESPHome', 'Frigate', 'n8n', 'Jellyfin', 'WAHA'],
  path: '/blog/20',
  tags: ['Proxmox', 'Docker', 'Home Assistant', 'Self-hosted'], color: 'f59e0b', accent: 'fde68a',
  style: 'house', height: 1.7, glyph: glyph('server'), specialty: 'homelab', secure: true,
}

export const cityProjects: CityProject[] = [
  ...projects
    .filter(p => overrides[p.id])
    .map((p) => {
      const o = overrides[p.id]!
      return {
        id: p.id,
        kind: 'project' as const,
        title: o.title ?? p.title,
        subtitle: o.subtitle ?? (p.subtitle as L10n),
        description: o.description ?? (p.description as L10n),
        feature: o.feature,
        highlights: o.highlights,
        runsOn: o.runsOn,
        services: o.services ?? [],
        path: p.path,
        repo: p.repo,
        image: p.image,
        tags: p.tags,
        year: p.year,
        color: p.color ?? '64748b',
        accent: o.accent,
        style: o.style,
        height: o.height,
        specialty: o.specialty,
        secure: !!o.secure,
        glyph: glyph(p.glyph ?? 'cube'),
      }
    }),
  ...extras,
]

/** every building on the map (projects + my home) */
export const cityBuildings: CityProject[] = [...cityProjects, homelab]

const cloud = (id: InfraId, title: string, color: string, g: string, subtitle: L10n, description: L10n, highlights: L10nList, path: string): CityProject => ({
  id: `cloud-${id}`, kind: 'cloud', title, subtitle, description, highlights, path,
  feature: {
    en: 'Click a building to see its data flying up to the cloud it runs on.',
    es: 'Haz clic en un edificio para ver sus datos subir a la nube donde corre.',
  },
  runsOn: [id], services: [], tags: [], color, accent: 'ffffff', style: 'cloud', height: 0, glyph: glyph(g), specialty: 'cloud', secure: false,
})

export const clouds: CityProject[] = [
  cloud('oracle', 'Oracle Cloud', 'c74634', 'oracle',
    { en: 'Always Free ARM machine: 4 vCPU · 24 GB', es: 'Máquina ARM Always Free: 4 vCPU · 24 GB' },
    { en: 'The public workhorse: an Always Free ARM instance running Docker stacks behind Traefik with Let’s Encrypt, tinyauth and Watchtower.', es: 'El caballo de batalla público: una instancia ARM Always Free con stacks Docker tras Traefik con Let’s Encrypt, tinyauth y Watchtower.' },
    { en: ['Docker stacks behind Traefik + Let’s Encrypt', 'tinyauth forward-auth for private apps', 'Watchtower auto-updates the GHCR images', 'Self-hosted Umami analytics'], es: ['Stacks Docker tras Traefik + Let’s Encrypt', 'tinyauth para proteger apps privadas', 'Watchtower actualiza las imágenes de GHCR', 'Analítica Umami self-hosted'] },
    '/blog/19'),
  cloud('vercel', 'Vercel', '111827', 'vercel',
    { en: 'Nuxt sites on the edge', es: 'Webs Nuxt en el edge' },
    { en: 'Where the Nuxt frontends ship with zero config: marketing sites, tools and this blog.', es: 'Donde se publican los frontends Nuxt sin configuración: webs, herramientas y este blog.' },
    { en: ['Preview deployments on every push', 'Nitro “vercel” preset', 'Paired with Supabase, Stripe and Sentry when needed'], es: ['Despliegues de preview en cada push', 'Preset “vercel” de Nitro', 'Junto a Supabase, Stripe y Sentry cuando hace falta'] },
    'https://vercel.com'),
  cloud('github', 'GitHub', '24292f', 'github',
    { en: 'Actions · GHCR images · Pages', es: 'Actions · imágenes GHCR · Pages' },
    { en: 'Every repo builds itself: GitHub Actions produce multi-arch Docker images on GHCR, releases and GitHub Pages demos.', es: 'Cada repo se construye solo: GitHub Actions genera imágenes Docker multi-arch en GHCR, releases y demos en GitHub Pages.' },
    { en: ['Multi-arch (amd64 + arm64) images on GHCR', 'GitHub Pages demos and static sites', 'Semantic releases and CI checks'], es: ['Imágenes multi-arch (amd64 + arm64) en GHCR', 'Demos y webs estáticas en GitHub Pages', 'Releases semánticas y CI'] },
    'https://github.com/JuanmanDev'),
  cloud('aws', 'AWS', 'ff9900', 'aws',
    { en: 'Serverless: Lambda + DynamoDB', es: 'Serverless: Lambda + DynamoDB' },
    { en: 'Serverless experiments: the first Alexa skill ran on Lambda with a GitHub workflow and IAM, and the Telegram frame bot keeps its sessions in DynamoDB.', es: 'Experimentos serverless: la primera skill de Alexa corrió en Lambda con un workflow de GitHub e IAM, y el bot de Telegram guarda sesiones en DynamoDB.' },
    { en: ['AWS Lambda deployments from GitHub Actions', 'DynamoDB per-user sessions', 'CloudWatch logs'], es: ['Despliegues en AWS Lambda desde GitHub Actions', 'Sesiones por usuario en DynamoDB', 'Logs en CloudWatch'] },
    '/blog/13'),
]

export function findProject(id: string | null | undefined) {
  if (!id) return null
  return cityBuildings.find(p => p.id === id) ?? clouds.find(c => c.id === id) ?? null
}

/** projects hosted on a given cloud / the homelab */
export function hostedOn(infra: InfraId) {
  return cityBuildings.filter(p => p.runsOn.includes(infra))
}

export const INFRA_LABEL: Record<InfraId, { title: string, glyph: string[], color: string }> = {
  oracle: { title: 'Oracle Cloud', glyph: glyph('oracle'), color: 'c74634' },
  vercel: { title: 'Vercel', glyph: glyph('vercel'), color: '111827' },
  github: { title: 'GitHub', glyph: glyph('github'), color: '24292f' },
  aws: { title: 'AWS', glyph: glyph('aws'), color: 'ff9900' },
  homelab: { title: 'Homelab', glyph: glyph('server'), color: 'f59e0b' },
}

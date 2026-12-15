/**
 * Long-form work profile for the current TUI Musement role.
 * The printable CV stays short. This page holds the measured detail.
 * Figures cover Dec 2024 – Dec 2026 from git history on Juanma's machine.
 */

export interface WorkMetric {
  value: string
  label: string
}

export interface WorkBlock {
  title: string
  body: string
  points: string[]
}

export interface WorkPractice {
  practice: string
  prevents: string
}

export interface WorkLocale {
  kicker: string
  title: string
  role: string
  org: string
  dates: string
  lede: string
  metrics: WorkMetric[]
  sections: WorkBlock[]
  practicesTitle: string
  practicesIntro: string
  practices: WorkPractice[]
  winsTitle: string
  wins: string[]
  source: string
}

const en: WorkLocale = {
  kicker: 'Work profile',
  title: 'Tracking and data at TUI Musement',
  role: 'Senior frontend / tracking & data engineer',
  org: 'TUI Musement · Data & AI Enablers',
  dates: 'December 2024 – present',
  lede: 'Over two years I owned web tracking for TUI Musement\'s frontends end to end: the shared tracking library every app depends on, the cookie banner, consent, and the company-wide move from Google Tag Manager to Tealium. I turned a one-off migration into a repeatable, machine-checked 7-stage pipeline, built the tooling that did not exist, took several platforms live in production, and wrote the result back into documentation, AI agent instructions and engineering archetypes so other teams can do the same.',
  metrics: [
    { value: '2,100+', label: 'commits authored across about 40 repositories' },
    { value: '5', label: 'platforms live on Tealium in production, including ones owned by other teams' },
    { value: '23', label: 'Tealium profiles analysed or configured in the migration programme' },
    { value: '24', label: 'vendor playbooks (GA4, Ads, Meta, Criteo, Braze and others)' },
    { value: '578', label: 'commits to the shared tracking library' },
    { value: '~75', label: 'automation scripts for verification, audits and reconciliation' },
  ],
  sections: [
    {
      title: 'GTM to Tealium',
      body: 'I designed the migration repository from scratch: Extract, library change, consumer environment, Tealium config, server-side Collect, deep test, then fix and iterate. Promotion is gated. A run cannot go green against an old revision.',
      points: [
        'Live in production: Affiliate / Partner Hub, White Label (Jet2, easyJet, Priceline, RIU, LoveHolidays), the White Label widget, and River Cruises (production smoke 40/40).',
        'Server-side Collect live on every environment for CruiseConnect and CruiseConnect B2C. Tealium published on every environment for TUI Musement and Transfers.',
        'Dev environments stood up for Nova, GoTUI (105 GTM tags), TUI Tours, GetMyPickUp, Business Platform, the QR app and Channel Manager.',
        'Server-side path: three Collect tags per profile (dev, qa, prod), per-environment data sources into the shared EventStream profile, then EventBridge, Firehose, S3 and Snowflake.',
        'A library-less track for CMS platforms, and a trial of Tealium\'s native consent manager that shrank compiled utag.js from 172 KB to 70 KB on Business Platform.',
        'A canonical data-layer standard that is additive: existing consumers keep working.',
      ],
    },
    {
      title: 'Shared tracking library',
      body: 'Main contributor to the library used by every TUI Musement frontend.',
      points: [
        'Tealium as a subscriber: pre-parse init, CMP integration locked with Object.defineProperty, and Google Consent Mode v2.',
        'A GDPR consent leak (analytics still firing after Decline) fixed by mapping analytics to the personalization cookie, then proven with a full consent matrix on two platforms.',
        'Apps that overrode the context provider were silently dropping the library version and the Datadog session id. Fixed in the library.',
        'Tracking components, flattened payloads, A/B-test context, Transfers search tracking, and a pre-decision consent answer so server-side collection works before the banner is answered.',
      ],
    },
    {
      title: 'Tealium MCP server',
      body: 'A custom MCP server so AI agents can read, edit and publish Tealium iQ without wiping a profile.',
      points: [
        'A save guard blocks destructive saves (more than half the profile lost) and the malformed JSON that crashes the Tealium UI.',
        'Diagnostics for environment mismatches, label format, mapping health, and server-side profiles and connectors.',
        'Caught platform bugs that were invisible in the UI: extensions promoted only to dev, wrong wire values, an empty essential consent purpose, and labels stored as names instead of ids.',
      ],
    },
    {
      title: 'Cookie banner, consent and data quality',
      body: 'The banner is a web component. The data check joins internal tracking and Tealium on the event id.',
      points: [
        'Replaced the Contentful SDK with a zero-dependency fetch client, added request deadlines, CDN bundle checks, merge-request previews and a security pre-flight.',
        'Rolled Tealium cookie declarations out across brand slugs, and fixed partner sites that were silently showing musement.com privacy pages because a legal URL was missing.',
        'A Snowflake reconciliation published nightly: coverage, consent leaks, duplicates, 23-field parity and lost sessions. The same numbers are exposed as views.',
        'The remaining loss that is not a migration defect is browser blockers. A real revenue gap was separate: about 95% of PayPal and iDEAL purchases on TUI Musement were untracked after a Stripe return-URL change.',
      ],
    },
    {
      title: 'AI enablement',
      body: 'The migration knowledge is packaged so the next platform is not a chat transcript.',
      points: [
        'Frontend, data and core AI archetypes, with safety guards: a 2FA check, write-blocking when consent is denied, and publish guards.',
        'A tracking decisions register and data-check guidelines, plus twelve n8n archetype skills deployed to test and production.',
        'Specialised migration agents: orchestrator, extractor, tag migrator, browser verifier, merge-request creator and server-side Collect.',
      ],
    },
  ],
  practicesTitle: 'Practices I introduced',
  practicesIntro: 'Each one exists because the opposite already failed once.',
  practices: [
    { practice: 'Machine gates before any promotion', prevents: 'A green run against an old revision, or config that never compiled' },
    { practice: 'Snapshot after every publish, backup before every save', prevents: 'A Tealium change that cannot be undone' },
    { practice: 'Granular, additive edits only', prevents: 'A full-profile save wiping tags, load rules and extensions' },
    { practice: 'Consent category, label and purpose on every tag, plus a consent matrix', prevents: 'GDPR leaks and tags that are silently off' },
    { practice: 'GTM to Tealium parity capture, with documented waivers', prevents: 'Silent data differences after the migration' },
    { practice: 'Production smoke without test ids, and capture-and-abort for ad pixels in test', prevents: 'Polluting production data and ad accounts' },
    { practice: 'Fleet audits for Collect, readiness, legal links and the data layer', prevents: 'One platform drifting while the others look fine' },
    { practice: 'Additive data changes: a raw field is never renamed', prevents: 'Broken dashboards and broken internal tracking' },
  ],
  winsTitle: 'What shipped',
  wins: [
    'Affiliate, White Label (five partner brands), the widget and River Cruises on Tealium in production, with no leftover GTM requests and consent verified.',
    'A GDPR consent leak closed in the shared library, so the fix reached every app.',
    'Server-side collection that does not wait for the banner and can be replayed against internal tracking.',
    'A Tealium MCP server whose save guard and diagnostics caught bugs on every platform.',
    'A nightly data-loss page and Snowflake views used beyond the team.',
    'Untracked redirect-payment purchases found on TUI Musement.',
    'The same knowledge turned into AI archetypes, skills and guidelines for TUI.',
  ],
  source: 'Counts are commits I authored from December 2024 to December 2026 in the repositories cloned on my machine, plus the migration status notes. Work before that, or outside those repositories, is not included.',
}

const es: WorkLocale = {
  kicker: 'Perfil de trabajo',
  title: 'Tracking y datos en TUI Musement',
  role: 'Ingeniero senior de frontend, tracking y datos',
  org: 'TUI Musement · Data & AI Enablers',
  dates: 'Diciembre 2024 – actualidad',
  lede: 'Durante dos años fui el responsable del tracking web de los frontends de TUI Musement de punta a punta: la librería compartida de la que depende cada app, el banner de cookies, el consentimiento y el paso de toda la compañía de Google Tag Manager a Tealium. Convertí una migración puntual en un pipeline de 7 etapas que se puede repetir y verificar a máquina, construí las herramientas que no existían, puse varias plataformas en producción y devolví lo aprendido a documentación, instrucciones para agentes de IA y arquetipos de ingeniería para que otros equipos puedan hacer lo mismo.',
  metrics: [
    { value: '2.100+', label: 'commits de mi autoría en unos 40 repositorios' },
    { value: '5', label: 'plataformas en Tealium en producción, incluidas las de otros equipos' },
    { value: '23', label: 'perfiles de Tealium analizados o configurados en la migración' },
    { value: '24', label: 'playbooks de vendors (GA4, Ads, Meta, Criteo, Braze y otros)' },
    { value: '578', label: 'commits en la librería de tracking compartida' },
    { value: '~75', label: 'scripts de verificación, auditoría y reconciliación' },
  ],
  sections: [
    {
      title: 'De GTM a Tealium',
      body: 'Diseñé el repositorio de migración desde cero: extraer, cambio de librería, entorno del consumidor, configuración de Tealium, Collect en servidor, prueba profunda, y corregir. La promoción tiene compuertas. Una ejecución no puede salir en verde contra una revisión vieja.',
      points: [
        'En producción: Affiliate / Partner Hub, White Label (Jet2, easyJet, Priceline, RIU, LoveHolidays), el widget de White Label y River Cruises (smoke de producción 40/40).',
        'Collect en servidor en todos los entornos de CruiseConnect y CruiseConnect B2C. Perfil de Tealium publicado en todos los entornos de TUI Musement y Transfers.',
        'Entornos de desarrollo para Nova, GoTUI (105 tags de GTM), TUI Tours, GetMyPickUp, Business Platform, la app QR y Channel Manager.',
        'Camino en servidor: tres tags Collect por perfil (dev, qa, prod), fuentes de datos por entorno hacia el perfil compartido de EventStream, y después EventBridge, Firehose, S3 y Snowflake.',
        'Una vía sin librería para plataformas CMS, y una prueba del gestor de consentimiento nativo de Tealium que redujo el utag.js compilado de 172 KB a 70 KB en Business Platform.',
        'Un estándar de data layer canónico y aditivo: los consumidores que ya existían siguen funcionando.',
      ],
    },
    {
      title: 'Librería de tracking compartida',
      body: 'Principal contribuidor de la librería que usa cada frontend de TUI Musement.',
      points: [
        'Tealium como suscriptor: init antes del parseo, integración con la CMP bloqueada con Object.defineProperty y Google Consent Mode v2.',
        'Una fuga GDPR (la analítica seguía disparando tras Rechazar) resuelta mapeando la analítica a la cookie de personalización, y demostrada con una matriz de consentimiento completa en dos plataformas.',
        'Las apps que sustituían el proveedor de contexto perdían en silencio la versión de la librería y el id de sesión de Datadog. Arreglado en la librería.',
        'Componentes de tracking, payloads aplanados, contexto de tests A/B, tracking de búsqueda en Transfers y una respuesta de consentimiento previa a la decisión para que la recogida en servidor funcione antes del banner.',
      ],
    },
    {
      title: 'Servidor MCP de Tealium',
      body: 'Un servidor MCP propio para que los agentes de IA lean, editen y publiquen Tealium iQ sin borrar un perfil.',
      points: [
        'Un guarda de guardado bloquea saves destructivos (más de la mitad del perfil perdido) y el JSON malformado que rompe la interfaz de Tealium.',
        'Diagnóstico de desajustes de entorno, formato de etiquetas, salud de los mapeos y perfiles y conectores de servidor.',
        'Detectó fallos invisibles en la interfaz: extensiones promocionadas solo a dev, valores de cableado incorrectos, un propósito de consentimiento esencial vacío y etiquetas guardadas como nombres en vez de ids.',
      ],
    },
    {
      title: 'Banner, consentimiento y calidad del dato',
      body: 'El banner es un web component. La comprobación de datos une el tracking interno y Tealium por el id del evento.',
      points: [
        'Sustituí el SDK de Contentful por un cliente fetch sin dependencias, con plazos de petición, verificación del bundle en CDN, previews de merge request y un pre-flight de seguridad.',
        'Despliegue de las declaraciones de cookies de Tealium en los slugs de marca, y arreglo de sitios de partners que mostraban en silencio las páginas legales de musement.com porque faltaba una URL.',
        'Una reconciliación en Snowflake publicada cada noche: cobertura, fugas de consentimiento, duplicados, paridad de 23 campos y sesiones perdidas. Los mismos números están en vistas.',
        'La pérdida que no es un defecto de la migración viene de bloqueadores del navegador. El hueco de ingreso era otro: cerca del 95% de las compras con PayPal e iDEAL en TUI Musement quedaron sin tracking tras un cambio de URL de retorno de Stripe.',
      ],
    },
    {
      title: 'Habilitación de IA',
      body: 'El conocimiento de la migración está empaquetado para que la siguiente plataforma no dependa de un chat.',
      points: [
        'Arquetipos de IA de frontend, datos y core, con guardas: comprobación de 2FA, bloqueo de escritura si se deniega el consentimiento y guardas de publicación.',
        'Un registro de decisiones de tracking y guías de comprobación de datos, más doce skills de arquetipo para n8n desplegadas en test y producción.',
        'Agentes especializados de migración: orquestador, extractor, migrador de tags, verificador en navegador, creador de merge requests y Collect en servidor.',
      ],
    },
  ],
  practicesTitle: 'Prácticas que introduje',
  practicesIntro: 'Cada una existe porque lo contrario ya falló una vez.',
  practices: [
    { practice: 'Compuertas de máquina antes de cualquier promoción', prevents: 'Un verde contra una revisión vieja, o una config que nunca compiló' },
    { practice: 'Instantánea tras cada publish y copia antes de cada save', prevents: 'Un cambio en Tealium que no se puede deshacer' },
    { practice: 'Solo ediciones granulares y aditivas', prevents: 'Un save del perfil completo que borra tags, load rules y extensiones' },
    { practice: 'Categoría, etiqueta y propósito de consentimiento en cada tag, más una matriz', prevents: 'Fugas GDPR y tags apagados en silencio' },
    { practice: 'Captura de paridad GTM–Tealium, con exenciones documentadas', prevents: 'Diferencias de datos silenciosas después de migrar' },
    { practice: 'Smoke de producción sin ids de test, y captura y corte de píxeles de ads en test', prevents: 'Ensuciar datos de producción y cuentas de anuncios' },
    { practice: 'Auditorías de flota: Collect, readiness, enlaces legales y data layer', prevents: 'Una plataforma que se desvía mientras las demás parecen bien' },
    { practice: 'Cambios de datos aditivos: un campo raw no se renombra', prevents: 'Dashboards rotos y tracking interno roto' },
  ],
  winsTitle: 'Lo que quedó en producción',
  wins: [
    'Affiliate, White Label (cinco marcas), el widget y River Cruises en Tealium en producción, sin peticiones residuales a GTM y con el consentimiento verificado.',
    'Una fuga de consentimiento GDPR cerrada en la librería compartida, así que el arreglo llegó a todas las apps.',
    'Recogida en servidor que no espera al banner y se puede reproducir contra el tracking interno.',
    'Un servidor MCP de Tealium cuyo guarda y diagnósticos cazaron fallos en todas las plataformas.',
    'Una página nocturna de pérdida de datos y vistas de Snowflake usadas fuera del equipo.',
    'Compras por redirección sin tracking encontradas en TUI Musement.',
    'El mismo conocimiento convertido en arquetipos de IA, skills y guías para TUI.',
  ],
  source: 'Las cifras son commits de mi autoría entre diciembre de 2024 y diciembre de 2026 en los repositorios clonados en mi máquina, más las notas de estado de la migración. El trabajo anterior, o el que está fuera de esos repositorios, no entra en la cuenta.',
}

export const workProfile: Record<'en' | 'es', WorkLocale> = { en, es }

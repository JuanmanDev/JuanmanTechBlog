import tailwindcss from "@tailwindcss/vite";

// https://nuxt.com/docs/guide/directory-structure/nuxt.config#nuxt-config-file
export default defineNuxtConfig({
  // extends: ['@nuxt/ui-pro'],

  modules: [
    'nuxt-disqus',
    'nuxt-llms',
    '@nuxtjs/seo',
    '@nuxtjs/i18n',
    '@nuxt/ui',
    '@nuxt/content',
    '@nuxt/eslint',
    '@nuxt/fonts',
    '@tresjs/nuxt',
    'nuxt-og-image',
  ],

  content: {
    documentDriven: true,
    navigation: {
      fields: ['title', 'description', 'image', '_path', 'updated', 'created']
    },
    
    build: {
      markdown: {
        toc: {
          searchDepth: 1
        }
      }
    }
  },


  app: {
    pageTransition: {
      name: 'page',
      mode: 'out-in',
      //css: false,
      // onBeforeEnter: () => {
      //   window.scrollTo(0, 0);
      // }
    },
    
    head: {
      link: [
        { rel: 'mcp-server', href: '/.well-known/mcp.json', title: 'Juanman Tech MCP' },
        { rel: 'icon', type: 'image/x-icon', href: '/favicon.ico' },
        { rel: 'apple-touch-icon', sizes: '180x180', href: '/favicon/apple-touch-icon.png' },
        { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon/favicon-32x32.png' },
        { rel: 'icon', type: 'image/png', sizes: '16x16', href: '/favicon/favicon-16x16.png' },
        { rel: 'manifest', href: '/favicon/site.webmanifest' },
      ],
      script: [
        {
          src: 'https://umami.juanman.tech/script.js',
          'data-website-id': '177d5ec5-93e5-4a49-ac33-e296db832d57',
          async: true,
          defer: true
        }
      ]
    },
  },

  i18n: {
    baseUrl: 'https://juanman.tech',
    defaultLocale: 'en',
    locales: [{
      code: 'en',
      language: 'en-US',
      iso: 'en-US',
      file: 'en-US.json',
      name: 'English'
    },
    {
      code: 'es',
      language: 'es-ES',
      iso: 'es-ES',
      file: 'es-ES.json',
      name: 'Español'
    }
    ],
    langDir: '../locales/',
    lazy: true,
    compilation: {
      strictMessage: false,
    },
    customBlocks: {
      defaultSFCLang: 'json',
      globalSFCScope: false,
    },
    types: 'composition',
    detectBrowserLanguage: {
      useCookie: true,
      cookieKey: 'i18n_redirected',
      redirectOn: 'root',
    }
  },

  colorMode: {
    fallback: 'light',
    classSuffix: ''
  },

  css: [
    '~/assets/css/main.css'
  ],

  postcss: {
    plugins: {
      '@tailwindcss/postcss': {}, // Updated to use the new package
      autoprefixer: {}
    }
  },

  disqus: {
    shortname: 'juanmantech'
  },

  // ogImage: {
  //   strictNuxtContentPaths: true
  // },

  compatibilityDate: '2024-11-15',

  devtools: {
    enabled: true
  },

  tres: {
    devtools: true
  },

  llms: {
    domain: 'https://juanman.tech',
    title: 'Juanman Tech',
    description: 'Portfolio and notes by Juan Manuel Bécares (Juanma): Nuxt and Vue apps, MCP servers, Home Assistant integrations, tracking and consent, and self-hosted automations.',
    notes: [
      'WebMCP tools are registered in the browser on document.modelContext (navigator.modelContext is the legacy fallback). The same read-only data is available over HTTP at /api/mcp.',
      'WebMCP is a W3C Community Group draft, not a W3C Standard.',
    ],
    sections: [
      {
        title: 'Site',
        links: [
          { title: 'Home', href: 'https://juanman.tech/', description: 'Selected projects, blog and services' },
          { title: 'CV', href: 'https://juanman.tech/cv', description: 'Résumé of Juan Manuel Bécares' },
          { title: 'Blog', href: 'https://juanman.tech/blog', description: 'Notes on the homelab, Nuxt and the projects' },
          { title: 'Contact', href: 'https://juanman.tech/contact', description: 'Email and LinkedIn' },
        ],
      },
      {
        title: 'Projects',
        links: [
          { title: 'Hotelier Tools', href: 'https://hotelier.tools/', description: 'Hotel operations automation for Little Hotelier' },
          { title: 'Hostal Sol Zamora', href: 'https://hostalsolzamora.com/', description: 'Direct-booking site for a family hostal' },
          { title: 'Bus Salamanca', href: 'https://bussalamanca.juanman.tech/', description: 'Live bus map for Salamanca' },
          { title: 'MarkShield', href: 'https://markshield.juanman.tech/', description: 'In-browser watermarking for images and PDFs' },
          { title: 'aMule Nuxt', href: 'https://juanmandev.github.io/amule-nuxt/', description: 'Web UI and MCP server for aMule' },
        ],
      },
    ],
    full: {
      title: 'Juanman Tech',
      description: 'Juan Manuel Bécares builds Nuxt applications, MCP servers and Home Assistant integrations, and owns web tracking, consent and the Tealium migration at TUI Musement.',
    },
  },

  nitro: {
    plugins: ['~/scripts/copy-content-images'],
    // preset: 'cloudflare_pages',
    // ssr: false,
    prerender: {
      crawlLinks: true,
      routes: ['/'],
      ignore: [
        // Add paths that cause prerender errors
        '/api',
        '/admin'
      ],
      failOnError: false, // Prevents build failure on prerender errors
    },
    
    // Optional: Add more static routes that need prerendering
    routeRules: {
      '/**': { prerender: true },
      '/api/**': { robots: false, prerender: false },
      '/tools/**': { robots: false },
    }
  },

  site: {
    url: 'https://juanman.tech',
    name: 'Juanman Tech',
    description: 'Juan Manuel Bécares (Juanma), senior frontend, tracking and data engineer. Nuxt apps, MCP servers, Home Assistant integrations and automations.',
    defaultLocale: 'en',
  },

  robots: {
    credits: false,
    disallow: ['/api'],
  },

  schemaOrg: {
    identity: {
      type: 'Person',
      name: 'Juan Manuel Bécares',
      givenName: 'Juan Manuel',
      familyName: 'Bécares',
      alternateName: ['Juanma', 'Juanman'],
      jobTitle: 'Senior frontend, tracking and data engineer',
      url: 'https://juanman.tech',
      image: 'https://juanman.tech/image/cv/juanma.png',
      email: 'JuanmaDeveloper+contactjuanmantech@outlook.com',
      sameAs: [
        'https://github.com/JuanmanDev',
        'https://www.linkedin.com/in/jbecares/',
      ],
    },
  },

  
  vite: {
    plugins: [
      tailwindcss(),
    ],
    build: {
      rollupOptions: {
        external: []
      }
    },
    optimizeDeps: {
      exclude: ['data']
    }
  },
})
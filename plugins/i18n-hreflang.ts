/** The site root canonical keeps a trailing slash. Other paths do not. */
function rootSlash(href: unknown) {
  if (typeof href !== 'string') return href
  try {
    const url = new URL(href)
    if (url.pathname === '/' || url.pathname === '') return `${url.origin}/`
  }
  catch {
    // leave a relative or invalid href unchanged
  }
  return href
}

/**
 * Alternate-language links for Google. The sitemap already lists them;
 * the HTML set has to match, including a self link and x-default.
 * Canonical and og:locale stay with @nuxtjs/seo so they are not duplicated.
 */
export default defineNuxtPlugin({
  name: 'i18n-hreflang',
  dependsOn: ['i18n:plugin'],
  setup() {
    const i18nHead = useLocaleHead({ dir: false, lang: false, seo: true })

    useHead(() => {
      const link = i18nHead.value?.link ?? []
      const meta = i18nHead.value?.meta ?? []

      return {
        link: link
          .filter(item => item.rel === 'alternate')
          .map(item => ({ ...item, href: rootSlash(item.href) })),
        meta: meta.filter(item => item.property === 'og:locale:alternate'),
      }
    })
  },
})

/**
 * Content-Signal is a robots.txt convention for AI crawlers.
 * search and ai-input stay open. Training on the site stays off.
 */
export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('robots:robots-txt', (ctx: { robotsTxt: string }) => {
    if (ctx.robotsTxt.includes('Content-Signal:')) return
    ctx.robotsTxt = `# Content-Signal: search=yes, ai-input=yes, ai-train=no\n${ctx.robotsTxt}`
  })
})

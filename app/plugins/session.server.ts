export default defineNuxtPlugin({
  name: 'ylf-session-fetch-server',
  enforce: 'pre',
  async setup(nuxtApp) {
    nuxtApp.payload.isCached = Boolean(useRequestEvent()?.context.cache)
    if (nuxtApp.payload.serverRendered && !nuxtApp.payload.prerenderedAt && !nuxtApp.payload.isCached)
      await useUserSession().fetch()
  },
})

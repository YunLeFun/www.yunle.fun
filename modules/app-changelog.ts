import { defineNuxtModule } from '@nuxt/kit'
import { CHANGELOG_STORAGE, loadAppChangelog } from '../server/utils/app-changelog-cache'
import { APP_CHANGELOG_SOURCES } from '../shared/utils/app-changelog'

/** Nitro serves these public snapshots on cold starts and overlays newer syncs in memory. */
export default defineNuxtModule({
  meta: { name: 'app-changelog' },
  setup(_, nuxt) {
    if (nuxt.options.dev)
      return
    nuxt.hook('nitro:build:before', async (nitro) => {
      nitro.options.bundledStorage.push(CHANGELOG_STORAGE)
      const sources = Object.values(APP_CHANGELOG_SOURCES)
      const results = await Promise.all(sources.map(source => loadAppChangelog(nitro.storage, source, { mode: 'wait' })))
      // Warm one older page for shared repositories. Its notes stay out of the initial HTML.
      await Promise.all(sources.map((source, index) => {
        const page = results[index]?.nextPage
        return source.releaseTagPrefix && page
          ? loadAppChangelog(nitro.storage, source, { mode: 'wait', page })
          : undefined
      }))
      nitro.logger.info(`[app-changelog] Bundled ${results.filter(result => result.entries.length).length}/${sources.length} snapshots`)
    })
  },
})

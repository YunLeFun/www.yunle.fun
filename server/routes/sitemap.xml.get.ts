import type { AppRecord } from '~/types/app'
import { isOfficialOwner } from '../../app/config/apps'
import { CURATED_PRODUCT_SLUGS, resolveCanonicalProductSlug } from '../../shared/config/products'
import {
  extractErrorStatus,
  isConfirmedAppRemovalError,
  isRemovedPublicationStatus,
} from '../../shared/utils/app-availability'

export default defineEventHandler(async (event) => {
  const { public: { siteUrl } } = useRuntimeConfig(event)
  const catalog = await fetchAppsPlatformCached<{ items: AppRecord[] }>(event, '/v1/apps/public')
    .catch(() => null)

  const removedFlagships = new Set<string>()
  let hasLookupFailure = false

  if (catalog) {
    const presentFlagships = new Set<string>()
    for (const app of catalog.items) {
      const slug = app.marketShortName
      const canonical = slug ? resolveCanonicalProductSlug(slug) : null
      if (!canonical)
        continue
      if (isRemovedPublicationStatus(app.publicationStatus)) {
        removedFlagships.add(canonical)
        continue
      }
      if (
        app.isPublic
        && (!app.publicationStatus || app.publicationStatus === 'published')
        && (app.isOfficial || isOfficialOwner(app.ownerLogin))
      ) {
        presentFlagships.add(canonical)
      }
    }

    const missingFlagships = CURATED_PRODUCT_SLUGS.filter(
      slug => !presentFlagships.has(slug) && !removedFlagships.has(slug),
    )
    if (missingFlagships.length > 0) {
      await Promise.all(missingFlagships.map(async (slug) => {
        try {
          const response = await fetchAppsPlatformCached<{ app: AppRecord }>(
            event,
            `/v1/apps/public/${encodeURIComponent(slug)}`,
          )
          if (isRemovedPublicationStatus(response.app?.publicationStatus))
            removedFlagships.add(slug)
        }
        catch (error) {
          if (isConfirmedAppRemovalError(error)) {
            removedFlagships.add(slug)
            return
          }
          // Plain 404 means the flagship is not registered in the backend yet (e.g. static landing only).
          if (extractErrorStatus(error) === 404)
            return
          hasLookupFailure = true
        }
      }))
    }
  }

  setResponseHeader(event, 'content-type', 'application/xml; charset=utf-8')
  setResponseHeader(event, 'cache-control', catalog && !hasLookupFailure ? 'public, max-age=300' : 'no-store')
  return renderSitemap(siteUrl, catalog?.items ?? [], { removedFlagships })
})

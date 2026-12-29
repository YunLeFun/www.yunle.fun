import type { AppRecord } from '../../app/types/app'
import { isOfficialOwner } from '../../app/config/apps'
import { CURATED_PRODUCT_SLUGS, resolveCanonicalProductSlug } from '../../shared/config/products'
import { publicPages } from '../../shared/public-pages'
import { isRemovedPublicationStatus } from '../../shared/utils/app-availability'

type Listing = Pick<AppRecord, 'marketShortName' | 'isOfficial' | 'ownerLogin' | 'isPublic' | 'publicationStatus'>

export function renderSitemap(
  siteUrl: string,
  apps: Listing[],
  options: { removedFlagships?: Iterable<string> } = {},
) {
  const origin = new URL(siteUrl).origin
  const paths = new Set<string>(publicPages)
  const removedFlagships = new Set<string>()
  if (options.removedFlagships) {
    for (const slug of options.removedFlagships) {
      const canonical = resolveCanonicalProductSlug(slug)
      if (canonical)
        removedFlagships.add(canonical)
    }
  }

  for (const app of apps) {
    const slug = app.marketShortName
    const canonicalProduct = slug ? resolveCanonicalProductSlug(slug) : null
    if (canonicalProduct && isRemovedPublicationStatus(app.publicationStatus))
      removedFlagships.add(canonicalProduct)
  }

  for (const slug of CURATED_PRODUCT_SLUGS) {
    if (!removedFlagships.has(slug))
      paths.add(`/apps/${slug}`)
  }

  for (const app of apps) {
    if (!app.isPublic || (app.publicationStatus && app.publicationStatus !== 'published'))
      continue
    if (!app.isOfficial && !isOfficialOwner(app.ownerLogin))
      continue
    const slug = app.marketShortName
    if (!slug || !/^[\w-][\w.-]*$/.test(slug) || /^(?:new|download)$/i.test(slug))
      continue

    const canonicalProduct = resolveCanonicalProductSlug(slug)
    if (canonicalProduct) {
      if (!removedFlagships.has(canonicalProduct))
        paths.add(`/apps/${canonicalProduct}`)
    }
    else {
      paths.add(`/apps/${slug}`)
    }
  }

  const urls = Array.from(paths, path => `  <url><loc>${origin}${path}</loc></url>`)
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
  ].join('\n')
}

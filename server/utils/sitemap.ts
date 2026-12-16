import type { AppRecord } from '../../app/types/app'
import { isOfficialOwner } from '../../app/config/apps'
import { publicPages } from '../../shared/public-pages'

type Listing = Pick<AppRecord, 'marketShortName' | 'isOfficial' | 'ownerLogin' | 'isPublic' | 'publicationStatus'>

export function renderSitemap(siteUrl: string, apps: Listing[]) {
  const origin = new URL(siteUrl).origin
  const paths = new Set<string>(publicPages)
  for (const app of apps) {
    if (!app.isPublic || (app.publicationStatus && app.publicationStatus !== 'published'))
      continue
    if (!app.isOfficial && !isOfficialOwner(app.ownerLogin))
      continue
    const slug = app.marketShortName
    if (slug && /^[\w-][\w.-]*$/.test(slug) && !/^(?:new|download)$/i.test(slug))
      paths.add(`/apps/${slug}`)
  }

  const urls = Array.from(paths, path => `  <url><loc>${origin}${path}</loc></url>`)
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    '</urlset>',
  ].join('\n')
}

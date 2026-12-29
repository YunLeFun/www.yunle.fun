import type { AppChangelogResponse } from '../../shared/utils/app-changelog'
import {
  getAppChangelogSource,
  mergeChangelogEntries,
  parseChangelogMarkdownUpcoming,
  parseGitHubReleasesAtom,
} from '../../shared/utils/app-changelog'

const loadAppChangelog = defineCachedFunction(async (slug: string): Promise<AppChangelogResponse> => {
  const source = getAppChangelogSource(slug)
  if (!source)
    throw createError({ statusCode: 404, statusMessage: 'App changelog not found' })

  const atomUrl = `https://github.com/${source.githubRepo}/releases.atom`
  const changelogUrl = source.changelogFileUrl.replace(
    `https://github.com/${source.githubRepo}/blob/main/`,
    `https://raw.githubusercontent.com/${source.githubRepo}/main/`,
  )

  const [atomResult, markdownResult] = await Promise.allSettled([
    $fetch<string>(atomUrl, {
      responseType: 'text',
      timeout: 5000,
      retry: 0,
      headers: {
        accept: 'application/atom+xml, application/xml, text/xml',
      },
    }),
    $fetch<string>(changelogUrl, {
      responseType: 'text',
      timeout: 4000,
      retry: 0,
      headers: {
        accept: 'text/plain',
      },
    }),
  ])

  if (atomResult.status === 'rejected' && markdownResult.status === 'rejected')
    throw new Error(`Failed to load changelog sources for ${source.githubRepo}`)

  const released = atomResult.status === 'fulfilled'
    ? parseGitHubReleasesAtom(atomResult.value, source)
    : []
  const upcoming = markdownResult.status === 'fulfilled'
    ? parseChangelogMarkdownUpcoming(markdownResult.value, source)
    : []

  return {
    slug: source.slug,
    appName: source.appName,
    githubRepo: source.githubRepo,
    githubReleasesUrl: source.githubReleasesUrl,
    changelogFileUrl: source.changelogFileUrl,
    fetchedAt: new Date().toISOString(),
    entries: mergeChangelogEntries(upcoming, released),
    degraded: false,
  }
}, {
  name: 'app-changelog',
  maxAge: 600,
  swr: true,
  getKey: (slug: string) => {
    const prefix = getAppChangelogSource(slug)?.releaseTagPrefix
    return prefix ? `${slug}:${prefix}` : slug
  },
})

export default defineEventHandler(async (event): Promise<AppChangelogResponse> => {
  const query = getQuery(event)
  const slug = String(query.slug ?? '').trim().toLowerCase()
  const source = getAppChangelogSource(slug)
  if (!source)
    throw createError({ statusCode: 404, statusMessage: 'App changelog not found' })

  try {
    return await loadAppChangelog(source.slug)
  }
  catch {
    setResponseHeader(event, 'cache-control', 'no-store')
    return {
      slug: source.slug,
      appName: source.appName,
      githubRepo: source.githubRepo,
      githubReleasesUrl: source.githubReleasesUrl,
      changelogFileUrl: source.changelogFileUrl,
      fetchedAt: new Date().toISOString(),
      entries: [],
      degraded: true,
    }
  }
})

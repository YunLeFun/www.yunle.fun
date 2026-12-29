import { access, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadNuxtConfig } from '@nuxt/kit'

const rootDir = dirname(dirname(fileURLToPath(import.meta.url)))
const config = await loadNuxtConfig({ cwd: rootDir })
const routeRules = config.routeRules ?? {}
const outputRoots = [
  join(rootDir, '.output/public'),
  join(rootDir, '.edgeone/assets'),
  join(rootDir, 'dist'),
]
const clientShellRoutes = Object.entries(routeRules)
  .filter(([route, rule]) =>
    !route.includes('*')
    && rule?.prerender === true
    && rule?.ssr === false,
  )
  .map(([route]) => route)
  .sort()

if (clientShellRoutes.length === 0)
  throw new Error('No prerendered client-only routes were found in Nuxt routeRules')

const publicHubRoutes = ['/apps']
const verifiedRoutes = ['/login', '/wallet', ...publicHubRoutes, ...clientShellRoutes]
let selectedOutputRoot = ''

for (const outputRoot of outputRoots) {
  try {
    await access(join(outputRoot, 'login/index.html'))
    selectedOutputRoot = outputRoot
    break
  }
  catch {}
}

if (!selectedOutputRoot)
  throw new Error(`No client shell output found in ${outputRoots.join(' or ')}`)

const failures = []
const home = await readFile(join(selectedOutputRoot, 'index.html'), 'utf8')
for (const tag of home.match(/<link rel="stylesheet"[^>]*>/g) ?? []) {
  if (/href="\/_nuxt\/(?:entry|yunlefun-kit)\./.test(tag) && !tag.includes(' disabled'))
    failures.push(`/: blocking stylesheet in prerendered home: ${tag}`)
}

for (const route of verifiedRoutes) {
  const outputPath = join(selectedOutputRoot, route.slice(1), 'index.html')

  try {
    const html = await readFile(outputPath, 'utf8')
    const scriptTags = html.match(/<script[^>]*>/gi) ?? []
    const hasClientEntry = scriptTags.some(tag =>
      /type=["']module["']/i.test(tag)
      && /src=["']\/_nuxt\//i.test(tag),
    )
    if (!hasClientEntry)
      failures.push(`${route}: missing /_nuxt/ module entry in ${outputPath}`)
    if (route === '/login' && !/data-testid=["']oidc-login-entry["']/i.test(html))
      failures.push(`${route}: missing prerendered OIDC login entry in ${outputPath}`)
    if (route === '/wallet' && !html.includes('我的钱包'))
      failures.push(`${route}: missing prerendered wallet heading in ${outputPath}`)
    if (publicHubRoutes.includes(route)) {
      const mainStart = html.search(/<main\b/i)
      const mainOpenEnd = mainStart >= 0 ? html.indexOf('>', mainStart) : -1
      const mainEnd = mainOpenEnd >= 0 ? html.toLowerCase().indexOf('</main>', mainOpenEnd) : -1
      const mainContent = mainEnd >= 0 ? html.slice(mainOpenEnd + 1, mainEnd).trim() : ''
      if (!mainContent)
        failures.push(`${route}: missing non-empty prerendered <main> in ${outputPath}`)
    }
  }
  catch (error) {
    failures.push(`${route}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

for (const staleRoute of ['apps/new/index.html', 'products/index.html', 'explore/index.html']) {
  try {
    await access(join(selectedOutputRoot, staleRoute))
    failures.push(`/${staleRoute.replace(/\/index\.html$/, '')}: stale static output must not exist after single-track /apps convergence`)
  }
  catch {}
}

if (failures.length > 0)
  throw new Error(`Invalid EdgeOne client shells:\n${failures.join('\n')}`)

console.log(`Verified prerendered /login, /wallet, ${publicHubRoutes.length} public hubs, and ${clientShellRoutes.length} EdgeOne client shells with module entry scripts`)

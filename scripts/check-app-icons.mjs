#!/usr/bin/env node
// 检查主站展示的应用图标是否与 YunLeFun/icons 应用素材目录一致。
//
// 规范来源：YunLeFun/icons 的 assets/catalog/app-assets.json。每个应用的 desktopAsset 记录维护者
// 选定的图标（thumbnail URL + SHA-256）。各应用站点的 favicon 只是标签页用的小尺寸伴随图，
// 可能经过简化或重绘，不能作为应用图标的对照。
//
// 主站展示图标的优先级：官方直连图标 → @yunlefun/icons 的 <appId>-app-icon.svg → sso-explorer 展示层配置。
// 脚本检查：
//   1. 不走 @yunlefun/icons 的应用，展示的图片是否来自官方源或目录选定的原图，且字节哈希一致；
//   2. 展示配置中的外部图标 URL 是否还能正常访问；
//   3. @yunlefun/icons 已提供完整图标的应用，是否已经接入 app/config/app-icons.ts。
//
// 用法：pnpm check:app-icons（需要网络）。设置 YLF_ICONS_ROOT=<icons 仓库路径> 可读取本地目录。
// 发现问题时以非零状态退出，可接入定时 CI。

import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const catalogUrl = 'https://raw.githubusercontent.com/YunLeFun/icons/main/assets/catalog/app-assets.json'
// 主站 appId 与素材目录 slug 不同的应用。
const catalogSlugByAppId = {
  saier: 'pixi-painter',
  cms: 'yunjian',
}

const appIconsSource = readFileSync(resolve(root, 'app/config/app-icons.ts'), 'utf8')
const explorerSource = readFileSync(resolve(root, 'app/config/sso-explorer.ts'), 'utf8')
const packageIcons = new Set(
  readdirSync(resolve(root, 'node_modules/@yunlefun/icons/svg'))
    .filter(file => file.endsWith('-app-icon.svg'))
    .map(file => file.replace(/-app-icon\.svg$/, '')),
)
const hostedIcons = new Map(
  [...appIconsSource.matchAll(/'([^']+)': '(https:\/\/[^']+)'/g)].map(([, id, url]) => [id, url]),
)
const registryOnlyIds = new Set(appIconsSource.match(/registryAppIconIds[^\n]*new Set\(\[([^\]]*)\]/)?.[1]?.match(/'([^']+)'/g)?.map(id => id.slice(1, -1)) ?? [])

async function loadCatalog() {
  const localRoot = process.env.YLF_ICONS_ROOT
  if (localRoot) {
    const file = resolve(localRoot, 'assets/catalog/app-assets.json')
    if (existsSync(file))
      return JSON.parse(readFileSync(file, 'utf8'))
  }
  const response = await fetch(catalogUrl, { signal: AbortSignal.timeout(15_000) })
  if (!response.ok)
    throw new Error(`无法读取素材目录 ${catalogUrl}（${response.status}）`)
  return response.json()
}

async function fetchBytes(url) {
  const response = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(15_000) })
  return { ok: response.ok, status: response.status, bytes: response.ok ? Buffer.from(await response.arrayBuffer()) : null }
}

const catalogAppIconBase = explorerSource.match(/catalogAppIconBase = '([^']+)'/)?.[1] ?? ''

function presentationLogoUrl(appId) {
  const block = explorerSource.match(new RegExp(`'${appId}': \\{([\\s\\S]*?)\\n  \\},`))?.[1]
  const fromCatalog = block?.match(/logoUrl: `\$\{catalogAppIconBase\}([^`]+)`/)?.[1]
  if (fromCatalog)
    return `${catalogAppIconBase}${fromCatalog}`
  return block?.match(/logoUrl: (?:import\.meta\.dev \? [^:]+ : )?'([^']+)'/)?.[1]
}

const discoverableWebApps = [...explorerSource.matchAll(/\{\s*clientId:\s*'([^']+)',\s*appId:\s*'([^']+)',\s*name:\s*'([^']+)',\s*applicationType:\s*'web'/g)]
  .map(([, clientId, appId, name]) => ({ clientId, appId, name }))

const catalog = await loadCatalog()
const catalogBySlug = new Map(catalog.assets.map(asset => [asset.slug, asset]))
const problems = []
const notes = []

const webApps = new Map()
for (const app of discoverableWebApps) {
  if (!webApps.has(app.appId))
    webApps.set(app.appId, app)
}

for (const [appId, app] of webApps) {
  const label = `${app.name} (${appId})`
  const shown = hostedIcons.get(appId) ?? presentationLogoUrl(appId)
  const asset = catalogBySlug.get(catalogSlugByAppId[appId] ?? appId)?.desktopAsset

  if (shown?.startsWith('https://')) {
    const reachable = await fetchBytes(shown).catch(error => ({ ok: false, status: error.message }))
    if (!reachable.ok)
      problems.push(`${label}: 展示图标 ${shown} 无法访问（${reachable.status}）`)
    if (hostedIcons.has(appId)) {
      const source = asset?.source?.url
      if (reachable.ok && source !== shown) {
        const official = source && await fetchBytes(source).catch(() => null)
        if (!official?.bytes?.equals(reachable.bytes))
          problems.push(`${label}: 直连图标与目录中的官方源 ${source} 不一致`)
      }
      continue
    }
  }

  const usesPackage = packageIcons.has(appId) && appIconsSource.includes(`/${appId}-app-icon`) && !registryOnlyIds.has(appId)
  if (usesPackage)
    continue

  const selected = asset?.usage === 'desktop-selected' ? asset.thumbnail : undefined
  if (!selected) {
    notes.push(`${label}: 素材目录中没有选定图标，跳过`)
    continue
  }

  if (shown !== selected.url) {
    problems.push(`${label}: 主站展示 ${shown ?? '（无）'}，素材目录选定 ${selected.url}`)
    continue
  }

  const image = await fetchBytes(selected.url).catch(() => ({ ok: false }))
  if (!image.ok)
    problems.push(`${label}: 选定图标 ${selected.url} 无法访问`)
  else if (createHash('sha256').update(image.bytes).digest('hex') !== selected.sha256)
    notes.push(`${label}: ${selected.url} 的字节哈希与目录记录不同（COS 可能做了图片压缩，请人工核对）`)
}

for (const appId of packageIcons) {
  if (webApps.has(appId) && !hostedIcons.has(appId) && !appIconsSource.includes(`/${appId}-app-icon`))
    problems.push(`${appId}: @yunlefun/icons 已提供 ${appId}-app-icon.svg，但 app/config/app-icons.ts 尚未接入`)
}

for (const note of notes)
  console.log(`note: ${note}`)

if (problems.length > 0) {
  for (const problem of problems)
    console.error(`error: ${problem}`)
  process.exit(1)
}

console.log(`ok: checked ${webApps.size} app icons`)

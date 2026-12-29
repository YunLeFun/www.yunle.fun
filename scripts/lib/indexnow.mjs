import { createHash } from 'node:crypto'

export const origin = 'https://www.yunle.fun'
export const key = 'b703b4f1e6e7064796c257b35b10cd3a'

export function publicUrls(xml) {
  const urls = new Set()
  for (const [, url] of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    if (!url.startsWith(`${origin}/`) || !/^\/[\w./-]*$/.test(url.slice(origin.length)) || new URL(url).href !== url)
      throw new Error('站点地图包含非规范网址')
    urls.add(url)
  }
  if (!urls.has(`${origin}/`))
    throw new Error('站点地图缺少首页')
  return urls
}

export async function getProduction(path, request = fetch) {
  const response = await request(origin + path, { redirect: 'error', signal: AbortSignal.timeout(15000) })
  if (!response.ok)
    throw new Error(`读取 ${path} 失败（HTTP ${response.status}）`)
  return response.text()
}

export async function submitUrls(urls, allowed, request = fetch) {
  const urlList = [...new Set(urls)]
  if (!urlList.length || urlList.length > 10000 || urlList.some(url => !allowed.has(url)))
    throw new Error('仅可提交站点地图内的 1 至 10000 个公开网址')
  if ((await getProduction(`/${key}.txt`, request)).trim() !== key)
    throw new Error('线上 IndexNow 验证文件内容不匹配')

  const result = await request('https://api.indexnow.org/indexnow', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: new URL(origin).hostname, key, urlList }),
  })
  if (![200, 202].includes(result.status))
    throw new Error(`IndexNow 提交失败（HTTP ${result.status}）`)
  return result.status
}

// 仅比较 Nuxt 输出的搜索摘要和正文，不把构建 ID、样式哈希或 SVG 动画变化当成内容更新。
export function pageContent(html, url) {
  const title = html.match(/<title>([^<]+)<\/title>/)?.[1]
  const description = html.match(/<meta name="description" content="([^"]*)"/)?.[1]
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1]
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1]
  if (!title || !main || canonical !== url || /<meta name="robots"[^>]*noindex/i.test(html))
    throw new Error('未获取到可索引的规范页面')
  const text = main.replace(/<(script|style|svg)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  if (!text)
    throw new Error('正文为空')
  return [title, description, text].join('\n')
}

export async function scanPages(previous, current, request = fetch) {
  const next = { ...previous }
  const changed = new Set()
  const allowed = new Set(current)
  const pending = new Set([...current, ...Object.keys(next)])
  const failures = []

  async function inspect(url, retry = true) {
    if (!url.startsWith(`${origin}/`) || new URL(url).href !== url || /[?#]/.test(url))
      throw new Error('无效的快照网址')
    let response
    const isRemovedCheck = !current.has(url)
    try {
      response = await request(url, {
        redirect: isRemovedCheck ? 'manual' : 'error',
        signal: AbortSignal.timeout(15000),
      })
    }
    catch (error) {
      if (retry && error.name === 'TimeoutError')
        return inspect(url, false)
      throw error
    }
    if (isRemovedCheck) {
      // 目录接口可能短时不可用。只有原公开页已移除或永久迁移至当前 sitemap 内的规范网址时才通知搜索引擎。
      await response.body?.cancel()
      if (response.status === 404 || response.status === 410) {
        delete next[url]
        changed.add(url)
        allowed.add(url)
      }
      else if (response.status === 301 || response.status === 308) {
        const location = response.headers.get('location')
        if (!location)
          throw new Error(`HTTP ${response.status} 缺少 Location`)
        const targetUrl = new URL(location, url)
        targetUrl.search = ''
        targetUrl.hash = ''
        if (!current.has(targetUrl.href))
          throw new Error(`意外重定向到 ${targetUrl.href}`)
        delete next[url]
        changed.add(url)
        allowed.add(url)
      }
      else if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }
      return
    }
    if (!response.ok || /noindex/i.test(response.headers.get('x-robots-tag') || ''))
      throw new Error(`无法索引（HTTP ${response.status}）`)
    const content = pageContent(await response.text(), url)
    const hash = createHash('sha256').update(content).digest('hex')
    if (previous && previous[url] !== null && previous[url] !== hash)
      changed.add(url)
    next[url] = hash
  }

  const queue = pending.values()
  async function worker() {
    for (const url of queue) {
      try {
        await inspect(url)
      }
      catch (error) {
        if (!previous)
          next[url] = null
        failures.push(url)
        console.warn(url, error.message)
      }
    }
  }
  await Promise.all([worker(), worker(), worker()])
  if (failures.length === pending.size)
    throw new Error('所有页面检查失败，保留已有快照')

  return { next, changed, allowed, failures, count: pending.size }
}

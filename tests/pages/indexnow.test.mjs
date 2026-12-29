import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { key, origin, publicUrls, scanPages, submitUrls } from '../../scripts/lib/indexnow.mjs'

const home = `${origin}/`
const sitemap = `<urlset><url><loc>${home}</loc></url></urlset>`

describe('indexNow', () => {
  it('publishes the verification file at the host root', () => {
    expect(readFileSync(new URL(`../../public/${key}.txt`, import.meta.url), 'utf8').trim()).toBe(key)
  })

  it.each(['https://www.yunle.fun.evil.test/', `${home}../login`, `${home}?ref=private`])('rejects %s', (url) => {
    expect(() => publicUrls(sitemap.replace('</urlset>', `<loc>${url}</loc></urlset>`))).toThrow()
  })

  it('never sends a private path or submits without a live key', async () => {
    const request = vi.fn().mockResolvedValue(new Response('mismatch'))
    await expect(submitUrls([`${home}wallet`], publicUrls(sitemap), request)).rejects.toThrow()
    expect(request).not.toHaveBeenCalled()
    await expect(submitUrls([home], publicUrls(sitemap), request)).rejects.toThrow()
    expect(request).toHaveBeenCalledTimes(1)
  })

  it.each([200, 202, 429])('handles IndexNow HTTP %i without automatic resubmission', async (status) => {
    const request = vi.fn().mockResolvedValueOnce(new Response(key)).mockResolvedValueOnce(new Response(null, { status }))
    const result = submitUrls([home, home], publicUrls(sitemap), request)
    if (status === 429)
      await expect(result).rejects.toThrow('429')
    else
      await expect(result).resolves.toBe(status)
    expect(request).toHaveBeenCalledTimes(2)
    expect(request.mock.calls[1][0]).toBe('https://api.indexnow.org/indexnow')
    expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({ host: 'www.yunle.fun', key, urlList: [home] })
  })
})

it('seeds a baseline, ignores asset churn, retains transient failures and confirms removals', async () => {
  const app = `${home}apps/todo`
  const added = `${home}apps/cook`
  const page = (url, text, id = 'a') => new Response(`<title>云乐坊</title><link rel="canonical" href="${url}"><main class="${id}">${text}</main>`)
  const initial = await scanPages(null, new Set([home, app]), async url => page(url, '正文'))
  expect(initial.changed.size).toBe(0)

  const second = await scanPages(initial.next, new Set([home, added]), async url =>
    url === app ? new Response(null, { status: 503 }) : page(url, '正文', 'b'))
  expect([...second.changed]).toEqual([added])
  expect(second.next[app]).toBe(initial.next[app])
  expect(second.failures).toEqual([app])

  const third = await scanPages(second.next, new Set([home, added]), async url =>
    url === app ? new Response(null, { status: 410 }) : page(url, url === home ? '新正文' : '正文'))
  expect(third.changed).toEqual(new Set([home, app]))
  expect(third.next).not.toHaveProperty([app])
})

it('retries a timed-out read once and never reports an outage as a deletion', async () => {
  const request = vi.fn().mockRejectedValue(new DOMException('timeout', 'TimeoutError'))
  await expect(scanPages({ [home]: 'old' }, new Set([home]), request)).rejects.toThrow('所有页面检查失败')
  expect(request).toHaveBeenCalledTimes(2)
})

it('treats 301 migration to a URL inside the current sitemap as migrated without failing', async () => {
  const oldUrl = `${home}apps/todo`
  const newUrl = `${home}products/todo`
  const page = (url, text) => new Response(`<title>云乐坊</title><link rel="canonical" href="${url}"><main>${text}</main>`)
  const result = await scanPages(
    { [home]: 'h1', [oldUrl]: 'o1' },
    new Set([home, newUrl]),
    async (url, init) => {
      if (url === oldUrl) {
        expect(init.redirect).toBe('manual')
        return new Response(null, { status: 301, headers: { location: '/products/todo' } })
      }
      return page(url, url === home ? '首页' : '产品')
    },
  )
  expect(result.failures).toEqual([])
  expect(result.changed).toEqual(new Set([home, oldUrl, newUrl]))
  expect(result.next).not.toHaveProperty(oldUrl)
})

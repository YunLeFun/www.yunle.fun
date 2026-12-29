import type { H3Event } from 'h3'
import { createStorage } from 'unstorage'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const upstream = vi.fn<typeof fetch>()
let handler: typeof import('../../server/api/app-changelog.get').default
let storage: ReturnType<typeof createStorage>

const merch = 'merch-v0.2.1'
const studio = 'studio-v0.5.5'

function feed(...tags: string[]) {
  return Response.json(tags.map(tag => ({
    tag_name: tag,
    published_at: '2026-12-12T12:00:00Z',
    body_html: '<h3>更新内容</h3><h4>✨ 新功能</h4><ul><li>新增模板</li></ul>',
  })))
}

function request(slug: string, mode?: 'preview' | 'wait', page?: string) {
  const background: Promise<unknown>[] = []
  const headers: Record<string, string> = {}
  const event = {
    path: `/api/app-changelog?slug=${slug}${mode ? `&mode=${mode}` : ''}${page ? `&page=${page}` : ''}`,
    node: { res: { setHeader: (key: string, value: string) => { headers[key] = value } } },
    waitUntil: (job: Promise<unknown>) => background.push(job),
  } as unknown as H3Event
  return { result: handler(event), headers, background }
}

describe('app changelog snapshots', () => {
  beforeEach(async () => {
    vi.resetModules()
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-29T12:00:00Z'))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    storage = createStorage()
    vi.stubGlobal('useStorage', () => storage)
    vi.stubGlobal('fetch', upstream.mockReset())
    handler = (await import('../../server/api/app-changelog.get')).default
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('only accepts configured apps and skips nonexistent Markdown sources', async () => {
    for (const slug of ['', 'unknown', '__proto__', 'constructor'])
      await expect(request(slug).result).rejects.toMatchObject({ statusCode: 404 })
    upstream.mockResolvedValueOnce(feed(merch, studio))
    const [a, b, c] = await Promise.all([request('YunMerch').result, request('saier').result, request('yunmerch').result])
    expect(a.entries.map(entry => entry.tag)).toEqual([merch])
    expect(b.entries.map(entry => entry.tag)).toEqual([studio])
    expect(c).toEqual(a)
    expect(await storage.getKeys()).toHaveLength(2)
    expect(upstream).toHaveBeenCalledTimes(1)
    expect(upstream).toHaveBeenCalledWith('https://api.github.com/repos/YunYouJun/saier/releases?per_page=10&page=1', expect.objectContaining({ credentials: 'omit' }))
    vi.advanceTimersByTime(599_999)
    const fresh = request('yunmerch', 'wait')
    expect(await fresh.result).toEqual(a)
    expect(fresh.headers['cache-control']).toContain('public')
    expect(upstream).toHaveBeenCalledTimes(1)
  })

  it('loads older public releases once per page and never edits the first page or repeats upcoming notes', async () => {
    for (const invalid of ['-1', '0', '2.1', '99999', '1%26foo', 'bar'])
      await expect(request('saier', 'wait', invalid).result).rejects.toMatchObject({ statusCode: 400 })
    expect(upstream).not.toHaveBeenCalled()
    const latest = feed('v2')
    latest.headers.set('Link', '<https://api.github.com/example?page=2>; rel="next"')
    upstream.mockResolvedValueOnce(latest).mockResolvedValueOnce(new Response('## 未发布\n- 待发'))
    const first = await request('todo', 'preview').result
    expect(first).toMatchObject({ nextPage: 2, entries: [{ upcoming: true }, { tag: 'v2' }] })
    upstream.mockResolvedValueOnce(feed('v1'))
    const second = await request('todo', 'wait', '2').result
    expect(second.nextPage).toBeUndefined()
    expect(second.entries.map(entry => entry.tag)).toEqual(['v1'])
    expect(second.entries[0]?.groups).toEqual([{ start: 0, category: 'feature' }])
    expect(await request('todo', 'wait').result).toEqual(first)
    expect(await request('todo', 'wait', '2').result).toEqual(second)
    expect(upstream).toHaveBeenCalledTimes(3)
    expect(upstream.mock.calls[2]?.[0]).toContain('per_page=10&page=2')
  })

  it('stops at the first product builds instead of paging through unrelated packages', async () => {
    const history = feed(merch, 'merch-macos-v0.1.1', 'merch-windows-v0.1.1', studio)
    history.headers.set('Link', '<https://api.github.com/example?page=2>; rel="next"')
    upstream.mockResolvedValueOnce(history)
    const [a, b] = await Promise.all([request('yunmerch').result, request('saier').result])
    expect(a.nextPage).toBeUndefined()
    expect(b.nextPage).toBe(2)
    expect(upstream).toHaveBeenCalledTimes(1)
  })

  it('uses publication dates and skips drafts, unpublished tags and unrelated products', async () => {
    const record = {
      tag_name: merch,
      published_at: '2026-12-20T12:00:00Z',
      updated_at: '2026-12-30T12:00:00Z',
      body_html: null,
    }
    upstream.mockResolvedValueOnce(Response.json([record, { ...record, draft: true }, { ...record, published_at: null }, { ...record, tag_name: studio }]))
    const result = await request('yunmerch').result
    expect(result.entries).toHaveLength(1)
    expect(result.entries[0]).toMatchObject({ tag: merch, date: '2026-12-20T12:00:00.000Z', bullets: [] })
  })

  it('can read public release pages during GitHub rate limiting and falls back to Atom on a cold failure', async () => {
    const html = `<section id="release-${merch}">
      <a href="/YunYouJun/saier/releases/tag/${merch}">云造</a>
      <relative-time datetime="2026-12-01T12:34:56Z"></relative-time>
      <div data-test-selector="body-content"><h3>更新内容</h3><h4>🐛 问题修复</h4><ul><li>修复闪退</li></ul></div>
      </section><a class="next_page" rel="next" href="/next">Next</a>`
    upstream.mockResolvedValueOnce(new Response('', { status: 403 })).mockResolvedValueOnce(new Response(html))
    expect(await request('yunmerch').result).toMatchObject({
      nextPage: 2,
      entries: [{ title: '云造', date: '2026-12-01T12:34:56.000Z', groups: [{ category: 'fix', start: 0 }] }],
    })
    expect(upstream.mock.calls[1]?.[0]).toBe('https://github.com/YunYouJun/saier/releases?page=1')
    upstream.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(new Response(`<feed><entry><link href="https://github.com/YunYouJun/saier/releases/tag/${studio}"/></entry></feed>`))
    expect((await request('saier').result).entries[0]?.source).toBe('releases-atom')
  })

  it('serves a bundled snapshot before a hanging body times out, then recovers without losing the sync time', async () => {
    upstream.mockResolvedValueOnce(feed(merch))
    const first = await request('yunmerch').result
    // Simulate a new process reading the build-time snapshot.
    vi.resetModules()
    handler = (await import('../../server/api/app-changelog.get')).default
    vi.advanceTimersByTime(86_400_000)
    upstream.mockResolvedValueOnce({ ok: true, text: () => new Promise(() => {}) } as Response)
    const stale = request('yunmerch')
    expect(await stale.result).toEqual({ ...first, stale: true })
    expect(stale.headers['cache-control']).toBe('no-store')
    expect(stale.background).toHaveLength(1)
    const followUp = request('yunmerch', 'wait')
    await vi.advanceTimersByTimeAsync(5000)
    await Promise.all(stale.background)
    expect(await followUp.result).toEqual({ ...first, stale: true })
    expect(upstream.mock.calls[1]?.[1]?.signal?.aborted).toBe(true)
    expect(await request('yunmerch').result).toEqual({ ...first, stale: true })
    expect(upstream).toHaveBeenCalledTimes(2)

    vi.advanceTimersByTime(30_000)
    upstream.mockResolvedValueOnce(feed('merch-v0.2.2'))
    const refresh = request('yunmerch')
    expect(await refresh.result).toMatchObject({ stale: true, fetchedAt: first.fetchedAt })
    await Promise.all(refresh.background)
    const latest = await request('yunmerch').result
    expect(latest).toMatchObject({ stale: false, degraded: false, entries: [{ tag: 'merch-v0.2.2' }] })
    expect(latest.fetchedAt).not.toBe(first.fetchedAt)
    expect(upstream).toHaveBeenCalledTimes(3)
  })

  it('limits a cold page preview to 500ms and rejoins its refresh without a second upstream request', async () => {
    upstream.mockImplementationOnce(() => new Promise(resolve => setTimeout(() => resolve(feed(merch)), 1500)))
    const preview = request('yunmerch', 'preview')
    await vi.advanceTimersByTimeAsync(500)
    expect(await preview.result).toMatchObject({ entries: [], pending: true, degraded: false, fetchedAt: null })
    expect(preview.headers['cache-control']).toBe('no-store')
    expect(preview.background).toHaveLength(1)
    expect(upstream.mock.calls[0]?.[1]?.signal?.aborted).toBe(false)
    const joined = request('yunmerch', 'wait')
    await vi.advanceTimersByTimeAsync(1000)
    expect(await joined.result).toMatchObject({ entries: [{ tag: merch }], degraded: false, stale: false })
    expect(await request('yunmerch', 'preview').result).toEqual(await joined.result)
    expect(upstream).toHaveBeenCalledTimes(1)
  })

  it('does not replace a good snapshot with a failed, malformed or unrelated release feed', async () => {
    upstream.mockResolvedValueOnce(feed(studio))
    const first = await request('saier').result
    for (const invalid of [new Response('', { status: 502 }), new Response('<html>gateway</html>'), new Response('<feed><entry>'), feed(), feed(merch)]) {
      vi.advanceTimersByTime(600_000)
      upstream.mockResolvedValueOnce(invalid)
      expect(await request('saier', 'wait').result).toEqual({ ...first, stale: true })
    }
    expect(upstream).toHaveBeenCalledTimes(6)
  })

  it('reuses a valid empty feed until expiry without hiding later failures or the first release', async () => {
    upstream.mockResolvedValueOnce(feed(studio))
    const first = await request('yunmerch', 'preview').result
    expect(first).toMatchObject({ entries: [], stale: false, degraded: false })
    vi.advanceTimersByTime(599_999)
    expect(await request('yunmerch', 'preview').result).toEqual(first)
    expect(upstream).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(1)
    upstream.mockResolvedValueOnce(feed())
    const second = await request('yunmerch', 'wait').result
    expect(second.fetchedAt).not.toBe(first.fetchedAt)
    vi.advanceTimersByTime(600_000)
    upstream.mockRejectedValueOnce(new Error('offline'))
    expect(await request('yunmerch', 'wait').result).toMatchObject({ entries: [], degraded: true, fetchedAt: null })
    upstream.mockResolvedValueOnce(feed(merch))
    expect(await request('yunmerch', 'wait').result).toMatchObject({ entries: [{ tag: merch }], degraded: false })
    expect(upstream).toHaveBeenCalledTimes(4)
  })

  it('preserves releases on a Markdown-only success and clears pending items only on valid Markdown', async () => {
    upstream.mockResolvedValueOnce(feed('v1')).mockResolvedValueOnce(new Response('## 未发布\n- 旧说明'))
    const first = await request('yunbox').result
    expect(first.entries.map(item => item.tag)).toEqual([null, 'v1'])
    expect(upstream.mock.calls[1]?.[0]).toBe('https://raw.githubusercontent.com/YunLeFun/yunbox/main/docs/changelog.md')

    vi.advanceTimersByTime(600_000)
    upstream.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(new Response('## 未发布\n- 新说明'))
    const partial = await request('yunbox', 'wait').result
    expect(partial).toMatchObject({ stale: true, fetchedAt: first.fetchedAt, entries: [{ bullets: ['新说明'] }, { tag: 'v1' }] })

    vi.advanceTimersByTime(600_000)
    upstream.mockResolvedValueOnce(feed('v2')).mockResolvedValueOnce(new Response('<html>error</html>'))
    const next = await request('yunbox', 'wait').result
    expect(next).toMatchObject({ stale: true, entries: [{ bullets: ['新说明'] }, { tag: 'v2' }] })

    vi.advanceTimersByTime(600_000)
    upstream.mockResolvedValueOnce(feed('v2')).mockResolvedValueOnce(new Response('# Changelog\n## v2\n- 已发布'))
    expect(await request('yunbox', 'wait').result).toMatchObject({ stale: false, entries: [{ tag: 'v2' }] })
  })

  it('does not cache a cold failure or let empty Markdown mask a failed release feed', async () => {
    upstream.mockImplementationOnce(() => new Promise(() => {})).mockResolvedValueOnce(new Response('# Changelog'))
    const cold = request('todo')
    await vi.advanceTimersByTimeAsync(5000)
    expect(await cold.result).toMatchObject({ stale: false, degraded: true, entries: [], fetchedAt: null })
    expect(cold.headers['cache-control']).toBe('no-store')
    expect(await storage.getKeys()).toEqual([])
    upstream.mockResolvedValueOnce(feed('v1')).mockRejectedValueOnce(new Error('network'))
    expect(await request('todo').result).toMatchObject({ stale: false, degraded: false, entries: [{ tag: 'v1' }] })
  })

  it('shows pending notes while releases are unavailable, then retries only the failed feed', async () => {
    upstream.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(new Response('## Unreleased\n- 一条说明'))
    const pending = request('todo')
    expect(await pending.result).toMatchObject({ degraded: true, stale: false, entries: [{ upcoming: true }] })
    expect(pending.headers['cache-control']).toBe('no-store')
    vi.advanceTimersByTime(30_000)
    upstream.mockResolvedValueOnce(feed('v1'))
    expect(await request('todo', 'wait').result).toMatchObject({ degraded: false, stale: false, entries: [{ upcoming: true }, { tag: 'v1' }] })
    expect(upstream).toHaveBeenCalledTimes(4)
    expect(upstream.mock.calls.filter(([url]) => String(url).includes('raw.githubusercontent.com'))).toHaveLength(1)
  })

  it('keeps usable results when the cache is unavailable', async () => {
    vi.spyOn(storage, 'getItem').mockRejectedValue(new Error('read'))
    vi.spyOn(storage, 'setItem').mockRejectedValue(new Error('write'))
    upstream.mockResolvedValueOnce(feed('v1'))
    expect(await request('cook').result).toMatchObject({ stale: false, degraded: false, entries: [{ tag: 'v1' }] })
  })
})

import { createApp, eventHandler, toWebHandler } from 'h3'
import { describe, expect, it } from 'vitest'
import canonicalAppRoutesMiddleware from '../../server/middleware/canonical-app-routes'

const app = createApp()
app.use(canonicalAppRoutesMiddleware)
app.use(eventHandler(() => new Response('PASS', { status: 200 })))
const serve = toWebHandler(app)

describe('canonical-app-routes server middleware', () => {
  it('redirects /explore, /products, and legacy aliases to /apps with verbatim query parameters', async () => {
    const query = '?from=docs&tag=a&empty=&tag=b&flag&q=%20'
    const exploreRes = await serve(new Request(`https://www.yunle.fun/explore${query}`))
    expect(exploreRes.status).toBe(301)
    expect(exploreRes.headers.get('location')).toBe(`/apps${query}`)

    const productsRes = await serve(new Request(`https://www.yunle.fun/products/yunyan${query}`))
    expect(productsRes.status).toBe(301)
    expect(productsRes.headers.get('location')).toBe(`/apps/yunyan${query}`)

    const headRes = await serve(new Request(`https://www.yunle.fun/apps/comments${query}`, { method: 'HEAD' }))
    expect(headRes.status).toBe(301)
    expect(headRes.headers.get('location')).toBe(`/apps/yunyan${query}`)

    const changelogRes = await serve(new Request('https://www.yunle.fun/products/todo/changelog?platform=macos'))
    expect(changelogRes.status).toBe(301)
    expect(changelogRes.headers.get('location')).toBe('/apps/todo/changelog?platform=macos')
  })

  it('redirects /apps/new and /apps/:slug/edit to /profile/apps', async () => {
    const createRes = await serve(new Request('https://www.yunle.fun/apps/new?from=profile'))
    expect(createRes.status).toBe(302)
    expect(createRes.headers.get('location')).toBe('/profile/apps/new?from=profile')

    const editRes = await serve(new Request('https://www.yunle.fun/apps/demo/edit?tab=links'))
    expect(editRes.status).toBe(302)
    expect(editRes.headers.get('location')).toBe('/profile/apps/demo/edit?tab=links')
  })

  it('passes through canonical /apps, flagship/cloud detail pages, and author routes', async () => {
    for (const path of ['/apps', '/apps/todo', '/apps/yunyan', '/apps/play', '/u/alice/apps/todo']) {
      const res = await serve(new Request(`https://www.yunle.fun${path}`))
      expect(res.status).toBe(200)
      expect(await res.text()).toBe('PASS')
    }
  })

  it('ignores non-GET/HEAD requests', async () => {
    const res = await serve(new Request('https://www.yunle.fun/explore', { method: 'POST' }))
    expect(res.status).toBe(200)
  })
})

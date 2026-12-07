import { createApp, createRouter, defineEventHandler, getRouterParam, toWebHandler } from 'h3'
import { describe, expect, it, vi } from 'vitest'

vi.stubGlobal('defineEventHandler', defineEventHandler)
vi.stubGlobal('getRouterParam', getRouterParam)

const { default: appSingularRedirect } = await import('../../server/routes/app/[slug].get')
const serve = toWebHandler(createApp().use(createRouter().get('/app/:slug', appSingularRedirect)))

describe('/app/:slug singular redirect', () => {
  it('redirects valid singular app path to plural /apps/:slug with query string', async () => {
    const response = await serve(new Request('https://www.yunle.fun/app/todo?from=docs'))
    expect(response.status).toBe(301)
    expect(response.headers.get('location')).toBe('/apps/todo?from=docs')
  })

  it('redirects invalid slugs safely to /explore', async () => {
    const badChar = await serve(new Request('https://www.yunle.fun/app/bad$slug'))
    expect(badChar.status).toBe(301)
    expect(badChar.headers.get('location')).toBe('/explore')

    const withSpace = await serve(new Request('https://www.yunle.fun/app/foo%20bar'))
    expect(withSpace.status).toBe(301)
    expect(withSpace.headers.get('location')).toBe('/explore')
  })
})

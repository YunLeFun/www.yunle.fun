import { createApp, createRouter, defineEventHandler, getRouterParam, toWebHandler } from 'h3'
import { describe, expect, it, vi } from 'vitest'

vi.stubGlobal('defineEventHandler', defineEventHandler)
vi.stubGlobal('getRouterParam', getRouterParam)

const { default: appSingularRedirect } = await import('../../server/routes/app/[slug].get')
const serve = toWebHandler(createApp().use(createRouter().get('/app/:slug', appSingularRedirect)))

describe('/app/:slug singular redirect', () => {
  it('redirects flagship slugs and aliases directly to /apps/:slug in one hop with verbatim query string', async () => {
    const todo = await serve(new Request('https://www.yunle.fun/app/todo?from=docs&tag=a&tag=b&empty='))
    expect(todo.status).toBe(301)
    expect(todo.headers.get('location')).toBe('/apps/todo?from=docs&tag=a&tag=b&empty=')

    const merch = await serve(new Request('https://www.yunle.fun/app/merch?q=%20'))
    expect(merch.status).toBe(301)
    expect(merch.headers.get('location')).toBe('/apps/yunmerch?q=%20')

    const comments = await serve(new Request('https://www.yunle.fun/app/comments'))
    expect(comments.status).toBe(301)
    expect(comments.headers.get('location')).toBe('/apps/yunyan')
  })

  it('redirects cloud app and reserved slugs directly to their canonical targets', async () => {
    const play = await serve(new Request('https://www.yunle.fun/app/play?from=home'))
    expect(play.status).toBe(301)
    expect(play.headers.get('location')).toBe('/apps/play?from=home')

    const download = await serve(new Request('https://www.yunle.fun/app/download?os=mac'))
    expect(download.status).toBe(301)
    expect(download.headers.get('location')).toBe('/download?os=mac')

    const create = await serve(new Request('https://www.yunle.fun/app/new?source=nav'))
    expect(create.status).toBe(302)
    expect(create.headers.get('location')).toBe('/profile/apps/new?source=nav')
  })

  it('redirects invalid slugs safely to /apps', async () => {
    const badChar = await serve(new Request('https://www.yunle.fun/app/bad$slug'))
    expect(badChar.status).toBe(301)
    expect(badChar.headers.get('location')).toBe('/apps')

    const withSpace = await serve(new Request('https://www.yunle.fun/app/foo%20bar'))
    expect(withSpace.status).toBe(301)
    expect(withSpace.headers.get('location')).toBe('/apps')
  })
})

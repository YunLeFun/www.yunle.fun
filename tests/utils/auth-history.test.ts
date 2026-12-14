// @vitest-environment happy-dom
import type { Router, RouterHistory } from 'vue-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRouter } from 'vue-router'
import { createAuthHistory } from '../../app/router.options'
import { navigateAfterAuth } from '../../app/utils/authNavigation'
import { authLink, authLocation, authRedirect, authReturnTarget } from '../../app/utils/authRoutes'

let history: RouterHistory | undefined
const raw = '#section%20two%2Bmore%2Fhere%3a%41'
const toast = { add: vi.fn() }

async function start(defer = false) {
  history?.destroy()
  history = createAuthHistory('/')
  const router = createRouter({
    history,
    routes: [{ path: '/:path(.*)*', component: {} }],
  })
  const initial = history.location
  await router.push(initial)
  const resolved = router.resolve(initial)
  if (defer)
    await router.replace({ path: resolved.path.replace(/\/$/, '') || '/', force: true })
  await router.replace({ path: resolved.path, query: resolved.query, hash: resolved.hash, force: true })
  return router
}

function traverse(router: Router, direction: 'back' | 'forward') {
  return new Promise<void>((resolve, reject) => {
    const remove = router.afterEach((_to, _from, failure) => {
      remove()
      if (failure)
        reject(failure)
      else
        resolve()
    })
    router[direction]()
  })
}

function expectHash(hash: string) {
  expect(window.location.hash).toBe(hash)
  expect(window.history.state.current).toBe(window.location.pathname + window.location.search + hash)
  expect(history?.location).toBe(window.history.state.current)
  expect(window.history.state).not.toHaveProperty('ylfRawHash')
}

afterEach(() => {
  history?.destroy()
  window.history.replaceState(null, '', '/')
})

describe('nuxt startup and real Vue Router web history', () => {
  it('reloads the second login and traverses both directions with identical decoded fragments', async () => {
    window.history.replaceState(null, '', '/login?redirect=%2Fclaim#A')
    const first = await start(true)
    await first.push('/login?redirect=%2Fpricing#%41')
    const router = await start(true)
    expectHash('#%41')
    expect(authReturnTarget(router.currentRoute.value)).toBe('/pricing#%41')
    expect(authReturnTarget(router.resolve('/login?redirect=/claim#A'))).toBe('/claim#A')
    await traverse(router, 'back')
    expectHash('#A')
    expect(authLink('/signup', authReturnTarget(router.currentRoute.value))).toBe('/signup?redirect=%2Fclaim#A')
    await traverse(router, 'forward')
    expectHash('#%41')
    expect(authReturnTarget(router.currentRoute.value)).toBe('/pricing#%41')
  })

  it.each(['/login', '/signup', '/claim', '/'])('preserves a direct %s, switch, active return and Back', async (path) => {
    window.history.replaceState(null, '', path + raw)
    const router = await start(path === '/login' || path === '/')
    expectHash(raw)
    const target = authReturnTarget(router.currentRoute.value)
    expect(target).toBe((path === '/claim' ? '/claim' : '/') + raw)
    await router.push(authLink(path === '/signup' ? '/login' : '/signup', target))
    expectHash(raw)
    await navigateAfterAuth(router, toast, target)
    expectHash(raw)
    await router.push('/pricing')
    await traverse(router, 'back')
    expectHash(raw)
    expect(authReturnTarget(router.currentRoute.value)).toBe(target)
  })

  it.each(['/account-status/', '/login', '/signup'])('redirects before the first normalized %s query has been committed', async (path) => {
    const initial = `${path}?redirect=%2Fclaim${raw}`
    window.history.replaceState(null, '', initial)
    history = createAuthHistory('/')
    const router = createRouter({ history, routes: [{ path: '/:path(.*)*', component: {} }] })
    await router.push(initial)
    const target = path === '/account-status/' ? '/login' : '/account-status'
    router.beforeEach(to => to.path === path ? authRedirect(target, to) : undefined)
    await router.replace({ ...router.resolve(initial), force: true })
    expect(window.location.pathname).toBe(target)
    expectHash(raw)
    expect(authReturnTarget(router.currentRoute.value)).toBe(`/claim${raw}`)
  })

  it('preserves a wallet fragment when the deferred shell omits a trailing slash', async () => {
    window.history.replaceState(null, '', `/wallet/?asset=coin${raw}`)
    const router = await start(true)
    expectHash(raw)
    expect(authReturnTarget(router.currentRoute.value)).toBe(`/wallet/?asset=coin${raw}`)
  })

  it('retains the original spelling through guard redirects and never applies canceled state to later routes', async () => {
    const router = await start()
    let restricted = true
    router.beforeEach((to) => {
      if (to.path === '/login' && restricted)
        return authRedirect('/account-status', to)
      if (to.path === '/account-status' && !restricted)
        return authLocation(authReturnTarget(to))
      if (to.path === '/blocked')
        return false
    })
    await router.replace(authLocation(authLink('/login', `/claim${raw}`)))
    expect(window.location.pathname).toBe('/account-status')
    expectHash(raw)
    expect(window.location.search).not.toContain('section')
    restricted = false
    await router.replace({ ...router.currentRoute.value, force: true })
    expect(window.location.pathname).toBe('/claim')
    expectHash(raw)
    await router.push('/pricing')
    await traverse(router, 'back')
    expectHash(raw)
    await router.replace(authLocation('/blocked#%41'))
    await router.push('/pricing#A')
    expectHash('#A')
  })
})

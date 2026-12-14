import type { RouterConfig } from '@nuxt/schema'
import type { HistoryState } from 'vue-router'
import { createWebHistory } from 'vue-router'
import { decodeHashForRouter, normalizedRouterPath, splitFragment } from '~/utils/authRoutes'

export function createAuthHistory(base = '/') {
  const history = createWebHistory(base)
  const { push, replace } = history
  const initial = splitFragment(history.location)
  const [pathname = ''] = initial.path.split('?')
  const normalizedPath = normalizedRouterPath(initial.path)
  let starting = Boolean(initial.hash)
  let bootstrapped = false
  history.listen(() => {
    starting = false
  })

  function write(method: typeof push, to: string, data?: HistoryState) {
    const { ylfRawHash, ylfRedirectHash, ...state } = data ?? {}
    const { path, hash } = splitFragment(to)
    let raw = ylfRawHash ?? ylfRedirectHash
    if (starting && method === replace && !raw) {
      // Nuxt may temporarily replace the first URL with its bare prerender
      // path before restoring query and hash at suspense resolution.
      if (!bootstrapped && to === initial.path + initial.hash) {
        bootstrapped = true
        return replace(to, state)
      }
      if (bootstrapped && !hash && to.replace(/\/$/, '') === pathname.replace(/\/$/, ''))
        return replace(initial.path + initial.hash, state)
      if (path === initial.path || path === normalizedPath)
        raw = initial.hash
    }
    starting = false
    const preserve = typeof raw === 'string' && raw.startsWith('#')
      && decodeHashForRouter(raw) === decodeHashForRouter(hash)
    method(preserve ? path + raw : to, state)
  }

  history.push = (to, data) => write(push, to, data)
  history.replace = (to, data) => write(replace, to, data)
  return history
}

export default <RouterConfig>{
  history: base => import.meta.client ? createAuthHistory(base) : undefined,
}

import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { resolveLegacyAppRedirect } from '../../shared/utils/app-routing'

describe('download route', () => {
  it('uses /download as the canonical route and redirects the legacy path via shared routing', () => {
    const root = new URL('../../', import.meta.url)

    expect(existsSync(new URL('app/pages/download.vue', root))).toBe(true)
    expect(existsSync(new URL('app/pages/apps/download.vue', root))).toBe(false)
    expect(resolveLegacyAppRedirect('/apps/download')).toEqual({ to: '/download', statusCode: 301 })
    expect(resolveLegacyAppRedirect('/app/download')).toEqual({ to: '/download', statusCode: 301 })
  })
})

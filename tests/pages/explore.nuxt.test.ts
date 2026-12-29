// @vitest-environment nuxt
import { describe, expect, it } from 'vitest'
import { homePage } from '../../app/config/home'
import { resolveLegacyAppRedirect } from '../../shared/utils/app-routing'

describe('explore legacy redirect', () => {
  it('redirects /explore to canonical /apps and points homepage CTA to /apps', () => {
    expect(resolveLegacyAppRedirect('/explore')).toEqual({ to: '/apps', statusCode: 301 })
    expect(resolveLegacyAppRedirect('/explore/')).toEqual({ to: '/apps', statusCode: 301 })
    expect(homePage.hero.action).toMatchObject({ label: '浏览应用', to: '/apps' })
    expect(homePage.hero.action).not.toHaveProperty('target')
  })
})

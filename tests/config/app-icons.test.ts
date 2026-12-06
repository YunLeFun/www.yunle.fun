// @vitest-environment nuxt
import { describe, expect, it } from 'vitest'
import { appIcons, resolveAppIconSrc } from '../../app/config/app-icons'

describe('resolveAppIconSrc', () => {
  it('prefers bundled local icons over upstream URLs except registry-only apps', () => {
    expect(resolveAppIconSrc({
      slug: 'smap',
      logo: 'https://smap.yunle.fun/smap-logo.svg',
    }, { preferLogo: true })).toBe(appIcons.smap)

    expect(resolveAppIconSrc({
      slug: 'drive',
      logo: 'https://drive.yunle.fun/drive-app-icon.svg',
    }, { preferLogo: true })).toBe('https://drive.yunle.fun/drive-app-icon.svg')
  })

  it('rewrites known broken legacy upstream icon URLs', () => {
    expect(resolveAppIconSrc({
      slug: 'paper-star',
      icon: 'https://play.yunle.fun/games/paper-star/icon.png',
    })).toBe('https://assets.play.yunle.fun/games/paper-star/runtime/v2/icon.png')
  })

  it('preserves unrecognized external URLs and falls back when empty', () => {
    expect(resolveAppIconSrc({
      slug: 'ai-sfc',
      icon: '/broken.png',
    })).toBe('/broken.png')

    expect(resolveAppIconSrc({
      slug: 'no-icon',
      icon: '   ',
      logo: '',
    })).toBeUndefined()
  })
})

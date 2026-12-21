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

  it('uses the live Studio app icon for official listings and the homepage', () => {
    const studio = { slug: 'advjs-studio', isOfficial: true, logo: '/old.ico', icon: '/old.svg' }
    expect(appIcons['advjs-studio']).toBe('https://studio.advjs.org/brand/advjs-studio-app-icon.svg')
    expect(resolveAppIconSrc(studio)).toBe(appIcons['advjs-studio'])
    expect(resolveAppIconSrc(studio, { preferLogo: true })).toBe(appIcons['advjs-studio'])
    expect(resolveAppIconSrc({ ...studio, isOfficial: false })).toBe('/old.svg')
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

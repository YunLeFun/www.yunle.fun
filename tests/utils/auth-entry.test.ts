import { describe, expect, it } from 'vitest'
import { parseAuthEntry } from '../../app/utils/auth-entry'
import { authLink, getSafeAccountStatusRedirect, resolvePostAuthDestination } from '../../app/utils/authRoutes'

describe('login entry context', () => {
  it('treats a missing or unsafe redirect as a direct visit', () => {
    expect(parseAuthEntry(undefined)).toEqual({ kind: 'direct', redirect: '/' })
    expect(parseAuthEntry('https://evil.example/wallet')).toEqual({ kind: 'direct', redirect: '/' })
    expect(parseAuthEntry('//evil.example/wallet')).toEqual({ kind: 'direct', redirect: '/' })
    expect(parseAuthEntry('/login?redirect=/wallet')).toEqual({ kind: 'direct', redirect: '/' })
  })

  it('recognises desktop device authorization and labelled site pages', () => {
    expect(parseAuthEntry('/link?code=WXYZ-1234')).toEqual({ kind: 'device', redirect: '/link?code=WXYZ-1234', userCode: 'WXYZ-1234' })
    expect(parseAuthEntry('/wallet?tab=coins')).toEqual({ kind: 'page', redirect: '/wallet?tab=coins', label: '钱包' })
    expect(parseAuthEntry('/clouds')).toEqual({ kind: 'page', redirect: '/clouds', label: '我的天空' })
    expect(parseAuthEntry('/settings/')).toMatchObject({ kind: 'page', label: '账号设置' })
    expect(parseAuthEntry('/profile/apps')).toMatchObject({ kind: 'page', label: '我的应用' })
    expect(parseAuthEntry('/profile/apps/new')).toMatchObject({ kind: 'page', label: '创建应用' })
    expect(parseAuthEntry('/apps/play')).toMatchObject({ kind: 'page', label: '浏览应用' })
    expect(parseAuthEntry('/explore?q=todo')).toMatchObject({ kind: 'page', label: '浏览应用' })
    expect(parseAuthEntry('/somewhere-new')).toMatchObject({ kind: 'page', label: null })
  })

  it.each([
    [undefined, '#section', '/signup#section'],
    ['/#section%20two', '', '/signup#section%20two'],
    ['/account-status?redirect=%2F%23section', '', '/signup#section'],
    ['/account-status?redirect=%2Fclaim%23tok', '#override', '/signup?redirect=%2Fclaim#override'],
    ['/claim?source=mail#token=secret', '', '/signup?redirect=%2Fclaim%3Fsource%3Dmail#token=secret'],
    [['/claim#old', '/other'], '#new', '/signup?redirect=%2Fclaim#new'],
    ['/account-status?redirect=%2Faccount-status%3Fredirect%3D%252Fclaim', '', '/signup'],
    ['//evil.example', '', '/signup'],
  ] as const)('preserves the outer fragment separately from %j', (redirect, hash, expected) => {
    expect(authLink('/signup', resolvePostAuthDestination(redirect, hash))).toBe(expected)
  })

  it('rejects loops and normalized external targets', () => {
    for (const path of ['/LOGIN/', '/signup', '/Auth/Callback', '/a/..//evil.example', '/account-status?redirect=/wallet', 'https://evil.example'])
      expect(getSafeAccountStatusRedirect(path)).toBe('/')
    expect(getSafeAccountStatusRedirect('/wallet?asset=coin')).toBe('/wallet?asset=coin')
  })
})

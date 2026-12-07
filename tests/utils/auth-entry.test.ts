import { describe, expect, it } from 'vitest'
import { parseAuthEntry, withAuthRedirect } from '../../app/utils/auth-entry'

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
    expect(parseAuthEntry('/somewhere-new')).toMatchObject({ kind: 'page', label: null })
  })

  it('carries the entry between login and signup', () => {
    expect(withAuthRedirect('/signup', parseAuthEntry(undefined))).toEqual({ path: '/signup' })
    expect(withAuthRedirect('/login', parseAuthEntry('/wallet'))).toEqual({ path: '/login', query: { redirect: '/wallet' } })
  })
})

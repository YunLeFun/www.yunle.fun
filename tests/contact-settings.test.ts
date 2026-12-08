import { describe, expect, it, vi } from 'vitest'
import { contactSettingsUrl, securitySettingsUrl } from '../app/utils/contactSettings'
import { fetchSecuritySummary } from '../app/utils/yunle-oidc'

describe('contact settings handoff', () => {
  it('keeps the original UID in the fragment on the fixed issuer', () => {
    const uid = 'Legacy/A?with=Case#x'
    for (const channel of ['phone', 'email'] as const) {
      const url = new URL(contactSettingsUrl('postgres', uid, channel)!)
      expect(url.origin + url.pathname).toBe('https://auth.yunle.fun/account/contacts')
      expect(url.search).toBe('')
      expect(Object.fromEntries(new URLSearchParams(url.hash.slice(1)))).toEqual({ uid, channel })
    }
  })
  it('requires the native writer and an existing signed-in UID', () => {
    for (const mode of ['cloudbase', 'frozen', '', 'invalid'])
      expect(contactSettingsUrl(mode, 'Legacy-A', 'email')).toBeUndefined()
    expect(contactSettingsUrl('postgres', undefined, 'phone')).toBeUndefined()
  })

  it('returns the unified security settings entry when native writer is active and respects custom authOrigin', () => {
    expect(securitySettingsUrl('postgres', 'Legacy-A')).toBe('https://auth.yunle.fun/account/security')
    expect(securitySettingsUrl('postgres', 'Legacy-A', 'https://auth-preview.yunle.fun/')).toBe('https://auth-preview.yunle.fun/account/security')
    expect(contactSettingsUrl('postgres', 'Legacy-A', 'email', 'https://auth-preview.yunle.fun/')).toBe('https://auth-preview.yunle.fun/account/contacts#uid=Legacy-A&channel=email')
    expect(securitySettingsUrl('postgres', 'Legacy-A', 'javascript:alert(1)')).toBe('https://auth.yunle.fun/account/security')
    for (const mode of ['cloudbase', 'frozen', '', 'invalid'])
      expect(securitySettingsUrl(mode, 'Legacy-A')).toBeUndefined()
    expect(securitySettingsUrl('postgres', undefined)).toBeUndefined()
  })

  it('fetches read-only security summary fail-softly', async () => {
    const okFetch = vi.fn(async () => Response.json({
      hasPassword: false,
      passkeyCount: 1,
      passkeyEnabled: true,
      passwordEnabled: true,
    })) as unknown as typeof fetch
    await expect(fetchSecuritySummary({
      authOrigin: 'https://auth.yunle.fun/',
      accessToken: 'tok-1',
      fetchFn: okFetch,
    })).resolves.toEqual({
      hasPassword: false,
      passkeyCount: 1,
      passkeyEnabled: true,
      passwordEnabled: true,
    })

    const badShapeFetch = vi.fn(async () => Response.json({
      hasPassword: 'yes',
      passkeyCount: -1,
    })) as unknown as typeof fetch
    await expect(fetchSecuritySummary({
      authOrigin: 'https://auth.yunle.fun',
      accessToken: 'tok-1',
      fetchFn: badShapeFetch,
    })).resolves.toBeNull()

    await expect(fetchSecuritySummary({
      authOrigin: 'https://auth.yunle.fun',
      accessToken: '',
    })).resolves.toBeNull()
  })
})

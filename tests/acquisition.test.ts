import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { captureAcquisitionTouch, parseAcquisitionContext, readAcquisitionContext } from '../app/utils/acquisition'
import { captureAcquisitionEntry, captureBrowserAcquisition } from '../app/utils/acquisition-storage'

function store() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) || null,
    setItem: (key: string, value: string) => { values.set(key, value) },
    removeItem: (key: string) => { values.delete(key) },
  }
}

afterEach(() => vi.unstubAllGlobals())

describe('acquisition across authentication redirects', () => {
  const now = Date.now()
  let stores: { local: ReturnType<typeof store>, session: ReturnType<typeof store> }
  beforeEach(() => {
    stores = { local: store(), session: store() }
  })

  it('captures only allowed fields, strips URL queries and keeps external referrer host', () => {
    const result = captureAcquisitionTouch(new URL('https://www.yunle.fun/pricing?utm_source=zhihu&code=private#secret'), 'https://link.zhihu.com/?target=private', now)
    expect(result).toMatchObject({ landingPath: '/pricing', referrerHost: 'link.zhihu.com', utmSource: 'zhihu' })
    expect(JSON.stringify(result)).not.toMatch(/private|secret|target|code/)
    const context = readAcquisitionContext({ version: 1, firstTouch: { ...result, landingPath: '/pricing?code=private#secret', referrerHost: 'user:password@host', uid: 'forged' } }, now)
    expect(context?.firstTouch?.landingPath).toBe('/pricing')
    expect(context?.firstTouch?.referrerHost).toBe('')
    expect(JSON.stringify(context)).not.toContain('forged')
  })

  it('preserves first touch across later document entries and keeps registration touch distinct', () => {
    const original = captureAcquisitionEntry(new URL('https://www.yunle.fun/?utm_source=zhihu'), '', stores, now)
    const returned = captureAcquisitionEntry(new URL('https://www.yunle.fun/pricing?utm_source=newsletter'), '', stores, now + 1000)
    expect(returned?.context?.firstTouch).toEqual(original?.context?.firstTouch)
    expect(returned?.context?.registerTouch?.utmSource).toBe('newsletter')
  })

  it('rejects oversized, expired or invalid context and internal referrers', () => {
    expect(parseAcquisitionContext('{malformed', now)).toBeNull()
    expect(parseAcquisitionContext('x'.repeat(4097), now)).toBeNull()
    expect(readAcquisitionContext({ version: 1, firstTouch: { capturedAt: now - 31 * 86400000 } }, now)).toBeNull()
    expect(captureAcquisitionTouch(new URL('https://www.yunle.fun/login'), 'https://cms.yunle.fun/', now).referrerHost).toBe('')
  })

  it('updates registration touch for later website login/signup UTM while preserving first touch', () => {
    const original = captureAcquisitionEntry(new URL('https://www.yunle.fun/?utm_source=first'), '', stores, now)
    const login = captureAcquisitionEntry(new URL('https://www.yunle.fun/login?utm_source=second'), '', stores, now + 1000)
    const signup = captureAcquisitionEntry(new URL('https://www.yunle.fun/signup?utm_medium=social&utm_campaign=third'), '', stores, now + 2000)
    expect(login?.context?.registerTouch?.utmSource).toBe('second')
    expect(signup?.context?.registerTouch).toMatchObject({ utmSource: '', utmMedium: 'social', utmCampaign: 'third' })
    expect(signup?.context?.firstTouch).toEqual(original?.context?.firstTouch)
    const authHop = captureAcquisitionEntry(new URL('https://www.yunle.fun/login?utm_source=invalid%3Avalue'), '', stores, now + 3000, 'navigation')
    expect(authHop).toEqual(signup)
  })

  it('captures ordinary auth SPA UTM without reusing document.referrer, and preserves the initial document capture', () => {
    vi.stubGlobal('window', { location: new URL('https://www.yunle.fun/login?utm_medium=social'), localStorage: stores.local, sessionStorage: stores.session })
    vi.stubGlobal('document', { referrer: 'https://www.baidu.com/search?q=private' })
    const documentEntry = captureBrowserAcquisition()
    expect(captureBrowserAcquisition('/login?utm_medium=social')).toEqual(documentEntry)
    const navigation = captureBrowserAcquisition('/signup?utm_source=newsletter')
    expect(navigation?.context?.firstTouch?.referrerHost).toBe('www.baidu.com')
    expect(navigation?.context?.registerTouch).toMatchObject({ landingPath: '/signup', utmSource: 'newsletter', referrerHost: '' })
  })

  it('keeps a new campaign on an ordinary SPA page through a later login without UTM', () => {
    vi.stubGlobal('window', { location: new URL('https://www.yunle.fun/pricing?utm_source=first'), localStorage: stores.local, sessionStorage: stores.session })
    vi.stubGlobal('document', { referrer: 'https://www.baidu.com/search?q=private' })
    const original = captureBrowserAcquisition()
    expect(captureBrowserAcquisition('/pricing?utm_source=first')).toEqual(original)
    const campaign = captureBrowserAcquisition('/pricing?utm_source=campaign')
    const login = captureBrowserAcquisition('/login')
    expect(login).toEqual(campaign)
    expect(login?.context?.firstTouch).toEqual(original?.context?.firstTouch)
    expect(login?.context?.registerTouch).toMatchObject({ landingPath: '/pricing', referrerHost: '', utmSource: 'campaign' })
  })
})

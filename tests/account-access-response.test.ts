import { describe, expect, it } from 'vitest'

import {
  classifyAccountAccessError,
  normalizeAccountAccessResponse,
} from '../app/composables/useAccountAccess'
import {
  buildAccountStatusLocation,
  getSafeAccountStatusRedirect,
} from '../app/utils/authRoutes'

describe('account access response boundary', () => {
  it('兼容 CloudBase 标准 envelope 和旧版直返对象', () => {
    expect(normalizeAccountAccessResponse({
      result: { state: 'admin_banned', restricted: true, caseId: 'BAN-1' },
    })).toMatchObject({ state: 'admin_banned', restricted: true, caseId: 'BAN-1' })
    expect(normalizeAccountAccessResponse({ state: 'active', restricted: false }))
      .toEqual({ state: 'active', restricted: false })
  })

  it('异常或未知响应一律失败关闭', () => {
    expect(normalizeAccountAccessResponse(null)).toEqual({ state: 'unavailable', restricted: true })
    expect(normalizeAccountAccessResponse({ result: { state: 'active' } }))
      .toEqual({ state: 'unavailable', restricted: true })
    expect(normalizeAccountAccessResponse({ result: { state: 'unknown', restricted: false } }))
      .toEqual({ state: 'unavailable', restricted: true })
  })

  it('准确分类网络异常、超时、401 会话过期与 5xx 服务异常', () => {
    expect(classifyAccountAccessError(new Error('unauthorized'), 401)).toBe('session_expired')
    expect(classifyAccountAccessError(new Error('bad gateway'), 502)).toBe('server')
    expect(classifyAccountAccessError(Object.assign(new Error('aborted'), { name: 'TimeoutError' }))).toBe('timeout')
    expect(classifyAccountAccessError(new Error('request timed out after 8000ms'))).toBe('timeout')
    expect(classifyAccountAccessError(new TypeError('Failed to fetch'))).toBe('network')
    expect(classifyAccountAccessError(new Error('forbidden'), 403)).toBe('server')
  })

  it('安全构建并校验 /account-status 返回路径，避免循环跳转', () => {
    expect(buildAccountStatusLocation('/')).toBe('/account-status')
    expect(buildAccountStatusLocation('/account-status?redirect=%2Fwallet')).toBe('/account-status')
    expect(buildAccountStatusLocation('/wallet?asset=coin')).toEqual({
      path: '/account-status',
      query: { redirect: '/wallet?asset=coin' },
    })
    expect(buildAccountStatusLocation('https://evil.example/phish')).toBe('/account-status')

    expect(getSafeAccountStatusRedirect('/wallet?asset=coin')).toBe('/wallet?asset=coin')
    expect(getSafeAccountStatusRedirect('/account-status')).toBe('/')
    expect(getSafeAccountStatusRedirect('/account-status?redirect=%2Fwallet')).toBe('/')
    expect(getSafeAccountStatusRedirect('https://evil.example')).toBe('/')
  })
})

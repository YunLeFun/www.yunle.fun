import { describe, expect, it } from 'vitest'

import {
  classifyAccountAccessError,
  normalizeAccountAccessResponse,
} from '../app/composables/useAccountAccess'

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
    expect(normalizeAccountAccessResponse({ result: [], state: 'active', restricted: false }))
      .toEqual({ state: 'unavailable', restricted: true })
    expect(normalizeAccountAccessResponse({ result: null, state: 'active', restricted: false }))
      .toEqual({ state: 'unavailable', restricted: true })
    expect(normalizeAccountAccessResponse({ result: 'active', state: 'active', restricted: false }))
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

  it.each([
    { ok: false, result: { state: 'active', restricted: false } },
    { result: { state: 'active', restricted: false, error: 'internal' } },
    { restricted: true, result: { state: 'active', restricted: false } },
    { statusCode: 503, state: 'active', restricted: false },
    { state: 'deletion_pending', restricted: true, recoverable: true, scheduledAt: 1e20 },
    { state: 'admin_banned', restricted: false },
    { state: 'active', restricted: true },
    { state: 'unavailable', restricted: true, reasonCode: 'internal' },
  ])('fails closed for invalid wire state %j', (value) => {
    expect(normalizeAccountAccessResponse(value)).toEqual({ state: 'unavailable', restricted: true })
  })
})

import { describe, expect, it } from 'vitest'
import { accountLabel } from '../../app/utils/displayName'

describe('accountLabel', () => {
  it('uses the profile service name verbatim, including the assigned default', () => {
    expect(accountLabel({ nickname: ' 云游者_uymn ', login: 'alice' })).toBe('云游者_uymn')
    expect(accountLabel({ nickname: '云游君', login: null })).toBe('云游君')
  })

  it('uses the public login or a neutral label when the nickname is unavailable', () => {
    expect(accountLabel({ nickname: ' ', login: 'alice' })).toBe('alice')
    for (const nickname of ['13800001234', '8613800001234', '+8613800001234'])
      expect(accountLabel({ nickname, login: null })).toBe('云乐坊账号')
    expect(accountLabel({ nickname: '', login: ' +8613800001234 ' })).toBe('云乐坊账号')
    expect(accountLabel(null)).toBe('云乐坊账号')
  })
})

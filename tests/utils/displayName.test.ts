import { describe, expect, it } from 'vitest'
import { accountLabel, profileNickname } from '../../app/utils/displayName'

describe('accountLabel', () => {
  it('uses the profile service name verbatim, including the assigned default', () => {
    expect(accountLabel({ nickname: ' 云游者_uymn ', login: 'alice' })).toBe('云游者_uymn')
    expect(accountLabel({ nickname: '云游君', login: null })).toBe('云游君')
  })

  it.each(['15906608053', '+8615906608053', '  ', undefined])('does not expose phone digits or store UI placeholders (%s)', (nickname) => {
    const profile = { nickname, login: 'public_handle' }
    expect(profileNickname(profile)).toBeUndefined()
    expect(accountLabel(profile)).toBe('云乐坊账号')
  })

  it('never promotes a login to a nickname when the service cannot supply a safe name', () => {
    expect(accountLabel({ nickname: ' ', login: 'alice' })).toBe('云乐坊账号')
    for (const nickname of ['13800001234', '8613800001234', '+8613800001234'])
      expect(accountLabel({ nickname, login: null })).toBe('云乐坊账号')
    expect(accountLabel({ nickname: '', login: ' +8613800001234 ' })).toBe('云乐坊账号')
    expect(accountLabel(null)).toBe('云乐坊账号')
  })
})

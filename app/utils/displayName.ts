import type { UserProfile } from '../types/social'
import { looksLikePhone } from './mask'

/** 默认昵称由资料服务生成。资料暂不可用时和授权页一样只显示中性名称。 */
export function accountLabel(profile: Pick<UserProfile, 'nickname' | 'login'> | null): string {
  const nickname = profile?.nickname?.trim()
  if (nickname && !looksLikePhone(nickname))
    return nickname
  const login = profile?.login?.trim()
  return login && !looksLikePhone(login) ? login : '云乐坊账号'
}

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

/**
 * djb2 字符串散列，返回 32 位无符号整数。稳定、无依赖、分布均匀，
 * 用于从 uid 派生默认昵称后缀和头像配色。
 */
export function hashDisplaySeed(input: string): number {
  let h = 5381
  for (let i = 0; i < input.length; i++)
    h = (((h << 5) + h) + input.charCodeAt(i)) >>> 0
  return h
}

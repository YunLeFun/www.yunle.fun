import type { UserProfile } from '../types/social'
import { looksLikePhone } from './mask'

type AccountProfile = Partial<Pick<UserProfile, 'nickname' | 'login'>>

/** 仅保存资料服务提供的昵称，避免把界面占位文案带入编辑表单。 */
export function profileNickname(profile?: AccountProfile | null): string | undefined {
  const nickname = typeof profile?.nickname === 'string' ? profile.nickname.trim() : ''
  return nickname && !looksLikePhone(nickname) ? nickname : undefined
}

/** 默认昵称由资料服务生成。资料暂不可用时和授权页一样只显示中性名称。 */
export function accountLabel(profile?: AccountProfile | null): string {
  return profileNickname(profile) ?? '云乐坊账号'
}

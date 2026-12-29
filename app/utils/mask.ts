/** 联系方式用 maskPhone 脱敏。展示昵称统一调用 displayName.ts 的 accountLabel。 */

/** 中国大陆手机号，包含带 86、+86 前缀的号码 */
const CN_MOBILE_RE = /^(?:\+?86)?1[3-9]\d{9}$/

/**
 * 手机号脱敏：`15906608053` → `159****8053`。
 * 非标准 11 位手机号时，对 ≥7 位的纯数字保留首 3 尾 2，其余原样返回。
 */
export function maskPhone(phone: string): string {
  const s = String(phone ?? '').trim()
  if (CN_MOBILE_RE.test(s))
    return s.replace(/(\d{3})\d{4}(\d{4})$/, '$1****$2')
  if (/^\d{7,}$/.test(s))
    return `${s.slice(0, 3)}****${s.slice(-2)}`
  return s
}

/** 判断一个展示名是否其实是裸手机号（OTP 默认昵称的典型形态） */
export function looksLikePhone(name?: string | null): boolean {
  return !!name && CN_MOBILE_RE.test(name.trim())
}

/**
 * 双层会话 · 清 cookie
 *
 * 清除持久会话 httpOnly cookie。客户端另行清理内存令牌并跳转 YunLeFun ID /logout。
 */
export default defineEventHandler(async (event) => {
  disableSessionResponseCaching(event)

  // CSRF：登出也是状态变更，挡跨站强制登出（见 server/utils/session-security.ts）
  assertSameOrigin(event)
  await clearUserSession(event)
  return { ok: true }
})

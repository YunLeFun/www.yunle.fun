import { resolveLegacyAppRedirect } from '#shared/utils/app-routing'

export default defineNuxtRouteMiddleware((to) => {
  const decision = resolveLegacyAppRedirect(to.path)
  if (!decision)
    return

  // 保持原导航的 push/replace 语义，避免点击旧链接跳到 /apps 后按返回跳过来源页。
  return navigateTo(
    {
      path: decision.to,
      query: to.query,
      hash: to.hash,
    },
    {
      redirectCode: decision.statusCode,
    },
  )
})

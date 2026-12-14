export default defineEventHandler(async (event) => {
  disableSessionResponseCaching(event)
  const accessToken = await requireAppsPlatformAccessToken(event)
  try {
    return await fetchAppsPlatform<Record<string, unknown>>(event, '/v1/account/access', accessToken)
  }
  catch (error) {
    const statusCode = error && typeof error === 'object'
      ? (error as { statusCode?: unknown }).statusCode
      : undefined
    if (typeof statusCode === 'number' && statusCode < 500)
      throw error
    throw createError({
      statusCode: 503,
      message: '账号状态服务暂不可用',
      cause: error,
    })
  }
})

import { isAnonymousSession } from '@yunlefun/sso'
import { deviceAuthorizationHttpError, deviceAuthorizationResult } from '~/utils/device-authorization'

type DeviceRequest
  = | { action: 'describeDevice' | 'approveDevice' | 'denyDevice', userCode: string, errorFormat: 'result' }
    | { action: 'listDevices' }
    | { action: 'revokeDevice', appId: string, deviceId: string }

export function useDesktopAuth() {
  const { app, auth } = useCloudbase()

  return async function callDesktopAuth<T>(data: DeviceRequest): Promise<T> {
    const credentials = await auth.getSession().catch(() => null)
    const session = credentials?.data?.session
    const token = session && !isAnonymousSession(session) ? session.access_token?.trim() : ''
    if (!token) {
      const { result } = await app.callFunction({ name: 'desktop-auth', data })
      return deviceAuthorizationResult<T>(result)
    }

    const response = await $fetch.raw<{ code?: unknown }>('https://api.yunle.fun/desktop-auth', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'authorization': `Bearer ${token}` },
      body: data,
      ignoreResponseError: true,
    })
    // Consent errors may arrive in a result envelope even on a non-2xx response.
    const result = deviceAuthorizationResult<T>(response._data)
    if (!response.ok)
      throw deviceAuthorizationHttpError(typeof response._data?.code === 'string' ? response._data.code : 'server_error')
    return result
  }
}

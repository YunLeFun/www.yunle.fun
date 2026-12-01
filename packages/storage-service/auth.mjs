import { createRemoteJWKSet, errors, jwtVerify } from 'jose'
import delegation from '../../cloudfunctions/user-storage-api/internal.js'

const readActions = new Set(['getStorageQuota', 'listStorageFiles', 'downloadStorageFile'])
const actions = new Set([...readActions, 'reserveStorageUpload', 'finalizeStorageUpload', 'renameStorageFile', 'deleteStorageFile'])

export class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function endpoint(value) {
  const url = new URL(value)
  if (url.username || url.password || url.search || url.hash || (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname))))
    throw new Error('Invalid file service identity endpoint')
  return url
}

export function createIdentity({ issuer, audience, clients, statusUrl, statusSecret, driveToken, resumeToken }) {
  endpoint(issuer)
  endpoint(audience)
  const statusEndpoint = endpoint(statusUrl)
  if (!clients?.length || clients.some(c => !c) || !statusSecret || statusSecret.length < 32)
    throw new Error('Missing file service identity configuration')
  const jwks = createRemoteJWKSet(new URL(`${issuer}/jwks`), { timeoutDuration: 2500 })
  return async (event, authorization) => {
    let uid
    let clientId
    let operation = event.action
    if (operation === 'invokeForDriveAsset' || operation === 'invokeForWebResume') {
      const drive = operation === 'invokeForDriveAsset'
      try {
        const delegated = drive ? delegation.assertDriveAssetDelegation(event, driveToken) : delegation.assertWebResumeDelegation(event, resumeToken)
        uid = delegated.userId
        operation = delegated.operation
        clientId = drive ? 'drive-storage' : 'web-resume-storage'
        if (uid !== event.userId)
          throw new Error('Invalid delegated subject')
      }
      catch { throw new HttpError(403, '文件服务委托无效') }
    }
    else {
      const bearer = /^Bearer ([\w.-]{16,8192})$/i.exec(authorization || '')
      if (!bearer)
        throw new HttpError(401, '请先登录')
      let payload
      try {
        ;({ payload } = await jwtVerify(bearer[1], jwks, { issuer, audience, typ: 'at+jwt', algorithms: ['EdDSA'], maxTokenAge: '5m', requiredClaims: ['sub', 'iat', 'exp', 'azp', 'client_id'] }))
      }
      catch (error) {
        if (error instanceof errors.JWKSTimeout || error instanceof TypeError || error.code === 'ERR_JOSE_GENERIC')
          throw new HttpError(503, '身份服务暂不可用')
        throw new HttpError(401, '文件访问凭据无效')
      }
      uid = payload.sub
      clientId = payload.client_id
      const allAudiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud]
      if (!clients.includes(clientId) || payload.azp !== clientId || allAudiences.some(a => a !== audience && a !== `${issuer}/oauth2/userinfo`))
        throw new HttpError(401, '文件访问凭据无效')
      const scope = readActions.has(operation) ? 'files:read' : 'files:write'
      if (typeof payload.scope !== 'string' || !payload.scope.split(' ').includes(scope))
        throw new HttpError(403, '缺少文件访问权限')
    }
    if (!actions.has(operation))
      throw new HttpError(400, '不支持的文件操作')
    if (typeof uid !== 'string' || !uid || uid === 'anon' || uid !== uid.trim() || uid.length > 64)
      throw new HttpError(401, '文件访问身份无效')
    let state
    try {
      const reply = await fetch(statusEndpoint, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8500), headers: { 'content-type': 'application/json', 'authorization': `Bearer ${statusSecret}` }, body: JSON.stringify({ uid, clientId }) })
      if (!reply.ok)
        throw new Error('Invalid account status response')
      state = await reply.json()
      if (state.uid !== uid || state.clientId !== clientId || typeof state.active !== 'boolean')
        throw new Error('Invalid account status response')
    }
    catch { throw new HttpError(503, '账号状态暂不可用') }
    if (!state.active)
      throw new HttpError(403, '账号当前不可执行该操作')
    return uid
  }
}

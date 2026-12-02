import { Buffer } from 'node:buffer'
import { createServer } from 'node:http'
import router from '../../cloudfunctions/user-storage-api/router.js'
import { HttpError } from './auth.mjs'
import { withOwner } from './postgres.mjs'

export function createFileServer({ pool, identity, providers, membershipReaders, uploadTtl, driveToken, resumeToken, webOrigins = [] }) {
  function profileForFile(file) {
    const preferred = file?.kind === 'asset' ? 'asset' : 'private'
    if (file?.storageBucket) {
      const profile = [preferred, ...Object.keys(providers)].find(name =>
        providers[name]?.bucket === file.storageBucket && providers[name].region === file.storageRegion)
      if (!profile)
        throw new HttpError(503, '历史文件存储位置不可用')
      return profile
    }
    return preferred
  }
  function queuedStore(db, profile) {
    const store = providers[profile]
    if (!store)
      return undefined
    return { ...store, deleteObject: key => db.enqueue(profile, key) }
  }
  return createServer({ requestTimeout: 30000, headersTimeout: 10000 }, async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
      res.end(JSON.stringify(body))
    }
    try {
      if (req.url !== '/v1/storage')
        throw new HttpError(404, '未找到此入口')
      if (req.headers.origin) {
        if (!webOrigins.includes(req.headers.origin))
          throw new HttpError(403, '此来源未获授权')
        res.setHeader('access-control-allow-origin', req.headers.origin)
        res.setHeader('vary', 'Origin')
        if (req.method === 'OPTIONS') {
          res.writeHead(204, { 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'Authorization, Content-Type', 'access-control-max-age': '600' }).end()
          return
        }
      }
      if (req.method !== 'POST')
        throw new HttpError(405, '文件操作需要 POST')
      if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json')
        throw new HttpError(415, '请求需要 JSON')
      const chunks = []
      let bytes = 0
      for await (const chunk of req) {
        bytes += chunk.length
        if (bytes > 16384)
          throw new HttpError(413, '请求过大')
        chunks.push(chunk)
      }
      let input
      try {
        input = JSON.parse(Buffer.concat(chunks).toString('utf8'))
      }
      catch {
        throw new HttpError(400, 'JSON 无效')
      }
      if (!input || typeof input !== 'object' || Array.isArray(input) || typeof input.action !== 'string')
        throw new HttpError(400, '文件操作无效')
      const uid = await identity(input, req.headers.authorization)
      const delegated = ['invokeForDriveAsset', 'invokeForWebResume'].includes(input.action)
      const operation = delegated ? input.operation : input.action
      const write = ['reserveStorageUpload', 'finalizeStorageUpload', 'renameStorageFile', 'deleteStorageFile'].includes(operation)
      const result = await withOwner(pool, uid, async (db) => {
        if (operation === 'reserveStorageUpload') {
          const payload = delegated ? (input.payload ??= {}) : input
          if (!payload.reservationId)
            payload.reservationId = await db.newReservationId()
        }
        return router.dispatch(input, {
          db,
          userId: uid,
          assertActiveAccount(subject) {
            if (uid !== subject)
              throw new HttpError(403, '文件所有者不匹配')
          },
          privateStorage: queuedStore(db, 'private'),
          assetStorageForFile(file) {
            const store = queuedStore(db, profileForFile(file))
            if (!store)
              throw new HttpError(503, '素材存储暂不可用')
            return store
          },
          driveStorageToken: driveToken,
          webResumeStorageToken: resumeToken,
        })
      }, { uploadTtl, write, profileForFile, membershipReaders })
      send(200, result)
    }
    catch (error) {
      if (error instanceof HttpError)
        send(error.status, { error: error.message })
      else if (error.code === '23505' || error.code === '55P03')
        send(409, { error: '文件操作发生冲突，请重试' })
      else if (error.code || error.cause)
        send(503, { error: '文件服务暂不可用' })
      else
        send(400, { error: '文件操作未完成，请检查文件状态及输入' })
    }
  })
}

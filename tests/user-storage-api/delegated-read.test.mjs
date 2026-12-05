import { Buffer } from 'node:buffer'
import http from 'node:http'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import delegation from '../../cloudfunctions/user-storage-api/internal.js'
import { HttpError } from '../../packages/storage-service/auth.mjs'
import { runGcOnce } from '../../packages/storage-service/server.mjs'
import { createFileServer } from '../../packages/storage-service/service.mjs'

function makeToken(name) {
  return `${name}-token-${'z'.repeat(32)}`
}

const driveToken = makeToken('drive')
const resumeToken = makeToken('resume')
const directoryToken = makeToken('dir')
const driveWriterToken = makeToken('drive-writer')
const resumeWriterToken = makeToken('resume-writer')

function createFakePool({ mode = 'shadow', membershipSource = 'snapshot', quotaExists = true } = {}) {
  const queries = []
  const quotaDoc = {
    _id: 'u1',
    userId: 'u1',
    baseLimitBytes: 100 * 1024 * 1024,
    usedBytes: 256,
    reservedBytes: 0,
    version: 1,
  }
  const fileDoc = {
    _id: 'file_1',
    userId: 'u1',
    appId: 'drive',
    kind: 'asset',
    status: 'active',
    fileName: 'hero.png',
    contentType: 'image/png',
    sizeBytes: 256,
    reservationId: 'res_test_0001',
    storageKey: 'user-storage/u1/drive/hero.png',
    storageBucket: 'b',
    storageRegion: 'r',
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
    finalizedAt: 1700000000000,
  }

  return {
    queries,
    async connect() {
      return {
        async query(sql, params) {
          queries.push(sql)
          if (sql.includes('file_service.control'))
            return { rows: [{ mode, membership_source: membershipSource }] }
          if (sql.includes('shadow_membership'))
            return { rows: [{ doc: null }] }
          if (sql.includes('SELECT source_doc FROM file_service.quotas'))
            return { rows: quotaExists ? [{ source_doc: quotaDoc }] : [], rowCount: quotaExists ? 1 : 0 }
          if (sql.includes('SELECT source_doc FROM file_service.files')) {
            const filter = params?.[1] || {}
            if (filter.status === 'reserved')
              return { rows: [], rowCount: 0 }
            return { rows: [{ source_doc: fileDoc }], rowCount: 1 }
          }
          return { rows: [], rowCount: 1 }
        },
        release() {},
      }
    },
  }
}

function createRealAppIdentity() {
  return async (input) => {
    if (input.action === 'invokeForDriveAsset') {
      try {
        return delegation.assertDriveAssetDelegation(input, driveToken).userId
      }
      catch {
        throw new HttpError(403, '文件服务委托无效')
      }
    }
    if (input.action === 'invokeForWebResume') {
      try {
        return delegation.assertWebResumeDelegation(input, resumeToken).userId
      }
      catch {
        throw new HttpError(403, '文件服务委托无效')
      }
    }
    throw new HttpError(401, '请先登录')
  }
}

function createTestServer(pool) {
  const makeProvider = () => ({
    bucket: 'b',
    region: 'r',
    deleteObject: async () => {},
    createDownloadUrl: async (key, disposition) => ({
      url: `https://cos.example/${key}?disposition=${disposition || 'attachment'}`,
      expiresAt: 1700000600000,
    }),
  })
  return createFileServer({
    pool,
    identity: createRealAppIdentity(),
    providers: {
      private: makeProvider(),
      asset: makeProvider(),
    },
    membershipReaders: {
      shanghai: async () => null,
      native: async () => null,
    },
    uploadTtl: 600,
    driveToken,
    resumeToken,
    directoryToken,
    driveWriterToken,
    resumeWriterToken,
    webOrigins: ['https://www.yunle.fun'],
  })
}

function sendRawRequest(origin, path, { method = 'POST', headers = {}, body } = {}) {
  const url = new URL(path, origin)
  return new Promise((resolve, reject) => {
    const req = http.request({
      hostname: url.hostname,
      port: url.port,
      path: url.pathname,
      method,
      headers,
    }, (res) => {
      const chunks = []
      res.on('data', chunk => chunks.push(chunk))
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8')
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: text ? JSON.parse(text) : null,
        })
      })
    })
    req.on('error', reject)
    if (body !== undefined)
      req.write(body)
    req.end()
  })
}

describe('storage-service /v1/storage/delegated-read', () => {
  const pool = createFakePool({ mode: 'shadow' })
  let server
  let origin

  beforeAll(async () => {
    server = createTestServer(pool)
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
    origin = `http://127.0.0.1:${server.address().port}`
  })

  afterAll(async () => {
    await new Promise(resolve => server.close(resolve))
  })

  it('rejects non-POST probes with 405, Guangzhou origin header, and no CORS header', async () => {
    const res = await sendRawRequest(origin, '/v1/storage/delegated-read', { method: 'GET' })
    expect(res.status).toBe(405)
    expect(res.headers['x-yunle-storage-origin']).toBe('guangzhou-delegated-read')
    expect(res.headers['access-control-allow-origin']).toBeUndefined()
  })

  it.each(['origin', 'cookie', 'authorization', 'content-encoding'])(
    'rejects forbidden %s header with 403',
    async (forbiddenHeader) => {
      const res = await sendRawRequest(origin, '/v1/storage/delegated-read', {
        headers: {
          'content-type': 'application/json',
          [forbiddenHeader]: forbiddenHeader === 'origin' ? 'https://www.yunle.fun' : 'val',
        },
        body: '{}',
      })
      expect(res.status).toBe(403)
      expect(res.headers['x-yunle-storage-origin']).toBe('guangzhou-delegated-read')
    },
  )

  it('rejects non-JSON and duplicate content-type headers with 415', async () => {
    const plainRes = await sendRawRequest(origin, '/v1/storage/delegated-read', {
      headers: { 'content-type': 'text/plain' },
      body: '{}',
    })
    expect(plainRes.status).toBe(415)

    const dupRes = await sendRawRequest(origin, '/v1/storage/delegated-read', {
      headers: { 'content-type': ['application/json', 'application/json'] },
      body: '{}',
    })
    expect(dupRes.status).toBe(415)
  })

  it('rejects write operations, writer tokens, mismatched app tokens, and malformed payloads', async () => {
    const cases = [
      {
        action: 'invokeForDriveAsset',
        appId: 'drive',
        operation: 'deleteStorageFile',
        payload: {},
        serviceToken: driveToken,
        userId: 'u1',
      },
      {
        action: 'invokeForDriveAsset',
        appId: 'drive',
        operation: 'getStorageQuota',
        payload: {},
        serviceToken: driveWriterToken,
        userId: 'u1',
      },
      {
        action: 'invokeForDriveAsset',
        appId: 'drive',
        operation: 'getStorageQuota',
        payload: {},
        serviceToken: resumeToken,
        userId: 'u1',
      },
      {
        action: 'invokeForDriveAsset',
        appId: 'drive',
        operation: 'listStorageFiles',
        payload: { limit: 101 },
        serviceToken: driveToken,
        userId: 'u1',
      },
      {
        action: 'invokeForDriveAsset',
        appId: 'drive',
        operation: 'getStorageQuota',
        payload: { unexpected: true },
        serviceToken: driveToken,
        userId: 'u1',
      },
    ]

    for (const payload of cases) {
      const res = await sendRawRequest(origin, '/v1/storage/delegated-read', {
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      })
      expect(res.status).toBe(403)
      expect(res.headers['x-yunle-storage-origin']).toBe('guangzhou-delegated-read')
    }
  })

  it('serves listStorageFiles and getStorageQuota with expected bodies', async () => {
    const listRes = await sendRawRequest(origin, '/v1/storage/delegated-read', {
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'invokeForDriveAsset',
        appId: 'drive',
        operation: 'listStorageFiles',
        payload: { skip: 0, limit: 10 },
        serviceToken: driveToken,
        userId: 'u1',
      }),
    })
    expect(listRes.status).toBe(200)
    expect(listRes.headers['x-yunle-storage-origin']).toBe('guangzhou-delegated-read')
    expect(listRes.body.items).toHaveLength(1)
    expect(listRes.body.items[0]).toMatchObject({ fileName: 'hero.png', appId: 'drive' })
    expect(listRes.body.quota).toMatchObject({ usedBytes: 256 })

    const quotaRes = await sendRawRequest(origin, '/v1/storage/delegated-read', {
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'invokeForWebResume',
        appId: 'web-resume',
        operation: 'getStorageQuota',
        payload: {},
        serviceToken: resumeToken,
        userId: 'u1',
      }),
    })
    expect(quotaRes.status).toBe(200)
    expect(quotaRes.body).toMatchObject({ userId: 'u1', usedBytes: 256, reservedBytes: 0 })

    const downloadRes = await sendRawRequest(origin, '/v1/storage/delegated-read', {
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'invokeForDriveAsset',
        appId: 'drive',
        operation: 'downloadStorageFile',
        payload: { reservationId: 'res_test_0001', disposition: 'inline' },
        serviceToken: driveToken,
        userId: 'u1',
      }),
    })
    expect(downloadRes.status).toBe(200)
    expect(downloadRes.headers['x-yunle-storage-origin']).toBe('guangzhou-delegated-read')
    expect(downloadRes.body.file).toMatchObject({ fileName: 'hero.png', appId: 'drive' })
    expect(downloadRes.body.downloadUrl).toBe('https://cos.example/user-storage/u1/drive/hero.png?disposition=inline')
    expect(downloadRes.body.quota).toMatchObject({ usedBytes: 256 })
  })

  it('enforces BEGIN READ ONLY with zero write SQL on /v1/storage/delegated-read even in writer mode', async () => {
    const writerPool = createFakePool({ mode: 'writer', membershipSource: 'native', quotaExists: false })
    const writerServer = createTestServer(writerPool)
    await new Promise(resolve => writerServer.listen(0, '127.0.0.1', resolve))
    const writerOrigin = `http://127.0.0.1:${writerServer.address().port}`

    try {
      const delegatedRes = await sendRawRequest(writerOrigin, '/v1/storage/delegated-read', {
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'invokeForDriveAsset',
          appId: 'drive',
          operation: 'getStorageQuota',
          payload: {},
          serviceToken: driveToken,
          userId: 'u1',
        }),
      })
      expect(delegatedRes.status).toBe(200)
      expect(delegatedRes.body).toMatchObject({ userId: 'u1', usedBytes: 0, reservedBytes: 0 })
      expect(writerPool.queries[0]).toBe('BEGIN READ ONLY')
      expect(writerPool.queries.some(sql => /^\s*(?:INSERT|UPDATE|DELETE)\b/i.test(sql))).toBe(false)
      expect(writerPool.queries.at(-1)).toBe('ROLLBACK')
      expect(writerPool.queries).not.toContain('COMMIT')

      writerPool.queries.length = 0
      const storageRes = await sendRawRequest(writerOrigin, '/v1/storage', {
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          action: 'invokeForDriveAsset',
          appId: 'drive',
          operation: 'getStorageQuota',
          payload: {},
          serviceToken: driveToken,
          userId: 'u1',
        }),
      })
      expect(storageRes.status).toBe(200)
      expect(writerPool.queries[0]).toBe('BEGIN')
      expect(writerPool.queries.at(-1)).toBe('COMMIT')
    }
    finally {
      await new Promise(resolve => writerServer.close(resolve))
    }
  })
})

describe('storage-service runGcOnce', () => {
  it('drains until empty', async () => {
    const drain = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    const stderr = { write: vi.fn() }
    const result = await runGcOnce({}, {}, new AbortController().signal, { drain, stderr })
    expect(result).toEqual({ drained: true, aborted: false, batches: 2 })
    expect(drain).toHaveBeenCalledTimes(3)
    expect(stderr.write).not.toHaveBeenCalled()
  })

  it('warns when reaching the batch limit', async () => {
    const drain = vi.fn().mockResolvedValue(true)
    const stderr = { write: vi.fn() }
    const result = await runGcOnce({}, {}, new AbortController().signal, { maxBatches: 3, drain, stderr })
    expect(result).toEqual({ drained: false, aborted: false, batches: 3 })
    expect(drain).toHaveBeenCalledTimes(3)
    expect(stderr.write).toHaveBeenCalledWith('File cleanup reached batch limit; pending deletions may remain.\n')
  })

  it('reports abort when signal is triggered', async () => {
    const controller = new AbortController()
    const drain = vi.fn().mockImplementation(async () => {
      controller.abort()
      return true
    })
    const stderr = { write: vi.fn() }
    const result = await runGcOnce({}, {}, controller.signal, { drain, stderr })
    expect(result).toEqual({ drained: false, aborted: true })
    expect(drain).toHaveBeenCalledTimes(1)
    expect(stderr.write).toHaveBeenCalledWith('File cleanup aborted before completion.\n')
  })

  it('propagates errors thrown by drain so caller finally closes pool', async () => {
    const drain = vi.fn().mockRejectedValue(new Error('cos timeout'))
    const stderr = { write: vi.fn() }
    await expect(runGcOnce({}, {}, new AbortController().signal, { drain, stderr })).rejects.toThrow('cos timeout')
  })
})

import { readFileSync } from 'node:fs'
import COS from 'cos-nodejs-sdk-v5'
import storage from '../../cloudfunctions/user-storage-api/cos-storage.js'

export function createProviders({ privateBucket, assetBucket, region, sessionFile, uploadTtl = 600, downloadTtl = 300 }) {
  if (!privateBucket || !region || !sessionFile || assetBucket === privateBucket || [privateBucket, assetBucket].some(bucket => bucket?.startsWith('7975-')))
    throw new Error('Invalid private storage profile')
  let sessionToken
  let cos
  function client(minValidity) {
    const { TmpSecretId, TmpSecretKey, Token, ExpiredTime } = JSON.parse(readFileSync(sessionFile, 'utf8'))
    if (!TmpSecretId || !TmpSecretKey || !Token || !Number.isFinite(ExpiredTime) || ExpiredTime * 1000 <= Date.now() + minValidity * 1000)
      throw Object.assign(new Error('COS session unavailable'), { code: 'COS_SESSION' })
    if (Token !== sessionToken) {
      cos = new COS({ SecretId: TmpSecretId, SecretKey: TmpSecretKey, SecurityToken: Token, Protocol: 'https:', KeepAlive: true, Timeout: 10000 })
      sessionToken = Token
    }
    return cos
  }
  function provider(bucket) {
    const methods = ['createUploadUrl', 'createDownloadUrl', 'headObject', 'getObject', 'acceptAsset', 'deleteObject', 'describeObject']
    const result = Object.fromEntries(methods.map(method => [method, function (...args) {
      const ttl = method === 'createUploadUrl' ? uploadTtl : method === 'createDownloadUrl' ? downloadTtl : 10
      const store = storage.createPrivateCosStorage({ bucket, region, cosClient: client(ttl), uploadUrlTtlSeconds: uploadTtl, downloadUrlTtlSeconds: downloadTtl, immutableUploads: true })
      // acceptAsset uses this.headObject and this.deleteObject; retain the transaction's deletion queue.
      return store[method].apply(this, args)
    }]))
    return { bucket, region, ...result }
  }
  return {
    stores: { private: provider(privateBucket), ...(assetBucket ? { asset: provider(assetBucket) } : {}) },
    async check() {
      for (const bucket of [privateBucket, assetBucket].filter(Boolean)) {
        const target = { Bucket: bucket, Region: region }
        const { ACL, Grants } = await client(10).getBucketAcl(target)
        if (ACL !== 'private' || !Array.isArray(Grants) || Grants.some(g => g.Grantee?.URI || g.Grantee?.ID === 'qcs::cam::anyone:anyone'))
          throw new Error('File storage requires a private COS bucket')
        const { VersioningConfiguration } = await client(10).getBucketVersioning(target)
        if (VersioningConfiguration.Status)
          throw new Error('Immutable signed uploads require an unversioned COS bucket')
      }
    },
  }
}

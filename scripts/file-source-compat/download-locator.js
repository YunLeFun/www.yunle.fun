'use strict'

const LEGACY = '7975-yunlefun-8g7ybcxc7345c490-1325586649'
const PRIVATE = 'yunlefun-private-1325586649'
const REGION = 'ap-shanghai'

function invalid() {
  throw new Error('文件存储位置与已授权文件不一致')
}

function downloadAccess(file, { userId, ownerPrefix, scopePrefix, delegatedDriveAsset, delegatedWebResume, getPrivateStorage, getAssetStorage }) {
  const key = file.storageKey
  if (file.status !== 'active' || file.userId !== userId || typeof key !== 'string' || !key.startsWith(ownerPrefix))
    invalid()
  if (delegatedDriveAsset ? file.appId !== 'drive' || file.kind !== 'asset' : file.kind === 'asset')
    invalid()
  if (delegatedWebResume && (file.appId !== 'web-resume' || file.kind !== 'resume'))
    invalid()
  if (file.objectKey && file.objectKey !== key)
    invalid()

  const cosRef = typeof file.fileId === 'string' && file.fileId.startsWith('cos://')
  const bucket = file.storageBucket || (cosRef ? file.fileId.slice(6).split('/')[0] : '')
  let storage
  if (bucket) {
    if (!file.appId || !file.reservationId || !key.startsWith(scopePrefix) || !key.slice(scopePrefix.length) || key.slice(scopePrefix.length).includes('/'))
      invalid()
    if (![LEGACY, PRIVATE].includes(bucket) || (file.storageRegion && file.storageRegion !== REGION)
      || (file.storageProvider && file.storageProvider !== 'cos') || (cosRef && file.fileId !== `cos://${bucket}/${key}`)) {
      invalid()
    }
    storage = bucket === PRIVATE ? getAssetStorage() : getPrivateStorage()
    if (storage.bucket !== bucket || storage.region !== REGION)
      invalid()
  }
  else {
    if (file.storageRegion && file.storageRegion !== REGION)
      invalid()
    storage = delegatedDriveAsset ? getAssetStorage() : getPrivateStorage()
  }
  function authorizedKey(value) {
    if (value !== key)
      invalid()
    return key
  }
  return {
    createDownloadUrl: (storageKey, ...args) => storage.createDownloadUrl(authorizedKey(storageKey), ...args),
    downloadFile: storageKey => storage.getObject(authorizedKey(storageKey)),
  }
}

module.exports = { downloadAccess }

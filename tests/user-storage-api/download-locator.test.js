import { describe, expect, it, vi } from 'vitest'
import locator from '../../scripts/file-source-compat/download-locator.js'

const legacyBucket = '7975-yunlefun-8g7ybcxc7345c490-1325586649'
const privateBucket = 'yunlefun-private-1325586649'
const region = 'ap-shanghai'
const prefix = 'user-storage/owner/saier/reservation/'
const key = `${prefix}project.json`
const file = { status: 'active', appId: 'saier', kind: 'project', reservationId: 'reservation', userId: 'owner', storageKey: key }
const location = { storageBucket: privateBucket, storageRegion: region, storageProvider: 'cos', objectKey: key, fileId: `cos://${privateBucket}/${key}` }

function context(overrides = {}) {
  const store = bucket => ({ bucket, region, createDownloadUrl: vi.fn(), getObject: vi.fn() })
  const legacy = store(legacyBucket)
  const current = store(privateBucket)
  return { legacy, current, options: { userId: 'owner', ownerPrefix: 'user-storage/owner/', scopePrefix: prefix, getPrivateStorage: () => legacy, getAssetStorage: () => current, ...overrides } }
}

describe('deployed CloudBase download locator', () => {
  it('selects the same catalog object for signed GET and inline reads', () => {
    const { options, current, legacy } = context()
    const read = locator.downloadAccess({ ...file, ...location }, options)
    read.createDownloadUrl(key, 'attachment')
    read.downloadFile(key)
    expect(current.createDownloadUrl).toHaveBeenCalledWith(key, 'attachment')
    expect(current.getObject).toHaveBeenCalledWith(key)
    expect(legacy.createDownloadUrl).not.toHaveBeenCalled()
    expect(legacy.getObject).not.toHaveBeenCalled()
    expect(() => read.downloadFile('user-storage/someone/else')).toThrow()
    expect(() => read.createDownloadUrl('user-storage/someone/else')).toThrow()
  })
  it('uses recorded COS references and preserves the original default for records without a locator', () => {
    const { options, legacy, current } = context()
    locator.downloadAccess({ ...file, fileId: location.fileId }, options).downloadFile(key)
    locator.downloadAccess(file, options).downloadFile(key)
    locator.downloadAccess({ ...file, ...location, storageBucket: legacyBucket, fileId: `cos://${legacyBucket}/${key}` }, options).downloadFile(key)
    expect(legacy.getObject).toHaveBeenCalledTimes(2)
    expect(current.getObject).toHaveBeenCalledTimes(1)
  })
  it.each([
    { userId: 'other' },
    { storageKey: 'user-storage/other/saier/reservation/project' },
    { objectKey: 'user-storage/owner/saier/other/target' },
    { storageBucket: 'unlisted' },
    { storageRegion: 'ap-guangzhou' },
    { storageProvider: 'third-party' },
    { fileId: `cos://${legacyBucket}/${key}` },
    { status: 'reserved' },
    { kind: 'asset' },
  ])('refuses inconsistent catalog metadata %j', (change) => {
    expect(() => locator.downloadAccess({ ...file, ...location, ...change }, context().options)).toThrow()
  })
  it('checks delegated scope on the final active record and rejects misconfigured providers', () => {
    const stored = { ...file, ...location }
    expect(() => locator.downloadAccess(stored, context({ delegatedWebResume: true }).options)).toThrow()
    expect(() => locator.downloadAccess(stored, context({ delegatedDriveAsset: true }).options)).toThrow()
    expect(() => locator.downloadAccess(stored, context({ getAssetStorage: () => ({ bucket: legacyBucket, region }) }).options)).toThrow()
  })
})

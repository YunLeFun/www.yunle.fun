import { readFileSync } from 'node:fs'
import { compileFunction } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'
import internal from '../../cloudfunctions/user-storage-api/internal.js'
import storageRouter from '../../cloudfunctions/user-storage-api/router.js'
import fence from '../../scripts/file-source-compat/source-fence.js'

const token = 'test-file-admission-service-token-1234567'
const operations = ['getStorageQuota', 'listStorageFiles', 'downloadStorageFile', 'reserveStorageUpload', 'finalizeStorageUpload', 'renameStorageFile', 'deleteStorageFile']

describe('legacy file source admission', () => {
  it('uses one atomic conditional update shared by separate invocations', async () => {
    let open = true
    const update = vi.fn(async () => ({ updated: open ? 1 : 0, code: '0' }))
    const where = vi.fn(() => ({ update }))
    const db = { collection: vi.fn(() => ({ where })), command: { inc: n => ({ inc: n }) } }
    await fence.admitSourceStorage(db, undefined)
    expect(db.collection).not.toHaveBeenCalled()
    await fence.admitSourceStorage(db, 'required')
    expect(db.collection).toHaveBeenCalledWith('storage_migration_control')
    expect(where).toHaveBeenCalledWith({ _id: 'legacy-file-service', protocol: 1, mode: 'open' })
    expect(update).toHaveBeenCalledWith({ admissions: { inc: 1 } })
    open = false
    await expect(fence.admitSourceStorage(db, 'required')).rejects.toMatchObject({ code: 'STORAGE_SOURCE_FENCED' })
    update.mockResolvedValueOnce({})
    await expect(fence.admitSourceStorage(db, 'required')).rejects.toThrow()
    update.mockRejectedValueOnce(new Error('database unavailable'))
    await expect(fence.admitSourceStorage(db, 'required')).rejects.toThrow('database unavailable')
    await expect(fence.admitSourceStorage(db, 'typo')).rejects.toThrow()
  })

  it('fences direct, delegated, quota-update-on-read and sweeper operations before storage side effects', async () => {
    const db = {}
    const original = vi.fn(async () => ({ route: 'original' }))
    const admit = vi.fn(async () => {
      throw new Error('frozen')
    })
    const env = { FILE_STORAGE_SOURCE_FENCE: 'required', DRIVE_STORAGE_INTERNAL_TOKEN: token, WEB_RESUME_STORAGE_INTERNAL_TOKEN: token, WEB_RESUME_SWEEPER_INTERNAL_TOKEN: token }
    const membership = vi.fn(async () => ({ route: 'member' }))
    const authority = vi.fn(async () => ({ route: 'status' }))
    const modules = {
      'node:process': { env },
      '@cloudbase/node-sdk': { init: () => ({ database: () => db, auth: () => ({ getUserInfo: () => ({ uid: 'u1' }) }) }) },
      './index': { main: original },
      './internal': internal,
      './router': storageRouter,
      './quota-read/delegate-status': { isDelegateStatusHttp: e => e.headers?.status, delegateStatusHttp: authority },
      './quota-read/membership-authority': { isMembershipHttp: e => e.headers?.member, membershipHttp: membership },
      './source-fence': { admitSourceStorage: admit },
    }
    const wrapper = {}
    const source = readFileSync(new URL('../../scripts/file-source-compat/source-entry.js', import.meta.url), 'utf8')
    compileFunction(source, ['require', 'exports'])(name => modules[name], wrapper)
    const events = operations.map(action => ({ action, admitLegacyStorage: false }))
    for (const [action, appId] of [['invokeForDriveAsset', 'drive'], ['invokeForWebResume', 'web-resume']]) {
      for (const operation of operations.filter(op => op !== 'renameStorageFile'))
        events.push({ action, appId, operation, userId: 'u1', serviceToken: token, payload: {} })
    }
    events.push({ action: 'sweepWebResumeTrash', serviceToken: token })
    for (const event of events)
      await expect(wrapper.main(event)).rejects.toThrow('frozen')
    expect(admit).toHaveBeenCalledTimes(events.length)
    expect(original).not.toHaveBeenCalled()
    await expect(wrapper.main({ action: 'sweepWebResumeTrash', serviceToken: 'bad' })).rejects.toThrow('鉴权')
    for (const headers of [{}, { member: true, status: true }])
      expect((await wrapper.main({ httpMethod: 'POST', headers, action: 'deleteStorageFile' })).statusCode).toBe(404)
    expect((await wrapper.main({ httpMethod: 'POST', path: '/storage-source-read/alternate', headers: { member: true } })).statusCode).toBe(404)
    expect(await wrapper.main({ httpMethod: 'POST', path: '/storage-source-read', headers: { member: true } })).toEqual({ route: 'member' })
    expect(await wrapper.main({ httpMethod: 'POST', path: '/storage-source-read', headers: { status: true } })).toEqual({ route: 'status' })
    env.FILE_STORAGE_SOURCE_FENCE = ''
    expect(await wrapper.main({ action: 'listStorageFiles' })).toEqual({ route: 'original' })
    expect(original).toHaveBeenCalledTimes(1)
    expect(admit).toHaveBeenCalledTimes(events.length)
  })
})

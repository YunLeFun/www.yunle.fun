import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = resolve(import.meta.dirname, '../..')

describe('shared account-api ownership', () => {
  it('has no legacy CloudBase account function or deployment config in www', () => {
    expect(existsSync(resolve(root, 'cloudfunctions'))).toBe(false)
    expect(existsSync(resolve(root, 'cloudbaserc.json'))).toBe(false)
  })

  it('pins the shared reward ticket protocol used by the Nuxt signer', () => {
    const directory = resolve(root, 'server/vendor/account-api')
    const manifest = JSON.parse(readFileSync(resolve(directory, 'source.json'), 'utf8'))
    expect(manifest.repository).toBe('YunLeFun/api')
    for (const [file, digest] of Object.entries(manifest.files)) {
      expect(createHash('sha256').update(readFileSync(resolve(directory, file))).digest('hex')).toBe(digest)
    }
  })
})

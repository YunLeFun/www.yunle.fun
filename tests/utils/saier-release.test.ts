import { describe, expect, it } from 'vitest'
import { resolveSaierWindowsRelease, saierWindowsFallback } from '../../app/utils/saier-release'

const installer = 'https://dl.yunle.fun/saier/studio-v0.4.0/Saier-Studio-windows-x86_64-setup.exe'
const portable = 'https://dl.yunle.fun/saier/studio-v0.4.0/Saier-Studio-windows-x86_64.zip'
const macosDmg = 'https://dl.yunle.fun/saier/studio-v0.4.0/Saier-Native-macos-arm64.dmg'
const stable = {
  schemaVersion: 1,
  product: 'Saier Studio',
  version: '0.4.0',
  tag: 'studio-v0.4.0',
  prerelease: false,
  assets: {
    windowsX64Installer: { url: installer },
    windowsX64Zip: { url: portable },
    macosNativeArm64Dmg: { url: macosDmg },
  },
}

describe('saier Windows downloads', () => {
  it('uses both Windows CDN files and native macOS DMG from the same stable release', () => {
    expect(resolveSaierWindowsRelease(stable)).toEqual({
      version: '0.4.0',
      installer,
      portable,
      macosDmg,
    })
  })

  it('accepts only timestamped release dates with an explicit timezone without breaking older downloads', () => {
    const publishedAt = '2026-12-22T14:21:45Z'
    expect(resolveSaierWindowsRelease({ ...stable, publishedAt }).publishedAt).toBe(publishedAt)
    for (const invalid of ['2026-12-22', 'invalid', '2026-12-22T14:21:45', '2026-99-99T25:00:00Z']) {
      const release = resolveSaierWindowsRelease({ ...stable, publishedAt: invalid })
      expect(release.publishedAt).toBeUndefined()
      expect(release.installer).toBe(installer)
    }
  })

  it('keeps valid Windows CDN links when macOS DMG is missing or untrusted', () => {
    expect(resolveSaierWindowsRelease({
      ...stable,
      assets: {
        windowsX64Installer: { url: installer },
        windowsX64Zip: { url: portable },
      },
    })).toEqual({
      version: '0.4.0',
      installer,
      portable,
      macosDmg: null,
    })

    expect(resolveSaierWindowsRelease({
      ...stable,
      assets: {
        ...stable.assets,
        macosNativeArm64Dmg: { url: 'https://example.org/Saier-Native-macos-arm64.dmg' },
      },
    })).toEqual({
      version: '0.4.0',
      installer,
      portable,
      macosDmg: null,
    })
  })

  it.each([
    null,
    { ...stable, prerelease: true },
    { ...stable, tag: 'studio-v0.4.1' },
    { ...stable, assets: {} },
    { ...stable, assets: { ...stable.assets, windowsX64Installer: { url: 'https://example.org/setup.exe' } } },
    { ...stable, assets: { ...stable.assets, windowsX64Zip: { url: portable.replace('0.4.0', '0.3.0') } } },
  ])('retains GitHub links for missing, untrusted or inconsistent releases (%#)', (manifest) => {
    expect(resolveSaierWindowsRelease(manifest)).toBe(saierWindowsFallback)
  })
})

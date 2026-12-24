import { describe, expect, it } from 'vitest'
import { isValidReleasePrefix, parseClientReleaseManifest } from '../../shared/utils/client-release-manifest'

const validManifest = {
  schemaVersion: 1,
  product: 'pad',
  updatedAt: '2026-12-24T04:00:00.000Z',
  platforms: {
    macos: {
      version: '0.1.1',
      tag: 'macos-v0.1.1',
      publishedAt: '2026-12-24T04:00:00.000Z',
      prerelease: false,
      minimumVersion: 'macOS 14.0+',
      releaseUrl: 'https://github.com/YunLeFun/pad/releases/tag/macos-v0.1.1',
      checksumsUrl: 'https://dl.yunle.fun/pad/macos-v0.1.1/SHA256SUMS.txt',
      assets: [{
        id: 'macos-dmg',
        kind: 'dmg',
        arch: 'universal',
        label: '下载 macOS DMG',
        fileName: 'YunPadMac-0.1.1.dmg',
        url: 'https://dl.yunle.fun/pad/macos-v0.1.1/YunPadMac-0.1.1.dmg',
        size: 123456,
        sha256: 'a'.repeat(64),
      }],
    },
    windows: {
      version: '0.2.0',
      tag: 'windows-v0.2.0',
      publishedAt: '2026-12-24T04:00:00.000Z',
      prerelease: false,
      checksumsUrl: 'https://dl.yunle.fun/pad/windows-v0.2.0/SHA256SUMS.txt',
      assets: [
        {
          id: 'win-x64',
          kind: 'portable',
          arch: 'x64',
          label: '下载 x64',
          fileName: 'YunPadWin-amd64.exe',
          url: 'https://dl.yunle.fun/pad/windows-v0.2.0/YunPadWin-amd64.exe',
          size: 4000,
          sha256: 'b'.repeat(64),
        },
        {
          id: 'win-arm64',
          kind: 'portable',
          arch: 'arm64',
          label: '下载 ARM64',
          fileName: 'YunPadWin-arm64.exe',
          url: 'https://dl.yunle.fun/pad/windows-v0.2.0/YunPadWin-arm64.exe',
          size: 4100,
          sha256: 'c'.repeat(64),
        },
      ],
    },
  },
}

describe('client-release-manifest contract v1', () => {
  it('validates product prefixes strictly', () => {
    expect(isValidReleasePrefix('pad')).toBe(true)
    expect(isValidReleasePrefix('saier-studio-2')).toBe(true)
    expect(isValidReleasePrefix('')).toBe(false)
    expect(isValidReleasePrefix('../pad')).toBe(false)
    expect(isValidReleasePrefix('Pad')).toBe(false)
    expect(isValidReleasePrefix('a/b')).toBe(false)
  })

  it('accepts valid multi-platform manifests', () => {
    const parsed = parseClientReleaseManifest(validManifest, 'pad')
    expect(parsed).not.toBeNull()
    expect(parsed?.platforms.macos?.version).toBe('0.1.1')
    expect(parsed?.platforms.windows?.assets).toHaveLength(2)
  })

  it('rejects mismatched product, prerelease != false, bad URLs, traversal, and missing android versionCode', () => {
    expect(parseClientReleaseManifest(validManifest, 'other')).toBeNull()
    expect(parseClientReleaseManifest({
      ...validManifest,
      platforms: { macos: { ...validManifest.platforms.macos, prerelease: true } },
    }, 'pad')).toBeNull()
    expect(parseClientReleaseManifest({
      ...validManifest,
      platforms: { macos: { ...validManifest.platforms.macos, prerelease: undefined } },
    }, 'pad')).toBeNull()
    expect(parseClientReleaseManifest({
      ...validManifest,
      platforms: {
        macos: {
          ...validManifest.platforms.macos,
          assets: [{ ...validManifest.platforms.macos.assets[0], url: 'https://dl.yunle.fun/pad/macos-v0.1.1/../evil.dmg' }],
        },
      },
    }, 'pad')).toBeNull()
    expect(parseClientReleaseManifest({
      ...validManifest,
      platforms: {
        android: {
          version: '0.1.0',
          tag: 'android-v0.1.0',
          publishedAt: '2026-12-24T04:00:00.000Z',
          prerelease: false,
          checksumsUrl: 'https://dl.yunle.fun/pad/android-v0.1.0/SHA256SUMS.txt',
          assets: [{
            id: 'apk',
            kind: 'apk',
            arch: 'universal',
            label: 'APK',
            fileName: 'pad.apk',
            url: 'https://dl.yunle.fun/pad/android-v0.1.0/pad.apk',
            size: 1000,
            sha256: 'd'.repeat(64),
          }],
        },
      },
    }, 'pad')).toBeNull()
  })
})

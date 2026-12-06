import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadNuxtConfig } from '@nuxt/kit'
import { describe, expect, it } from 'vitest'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const FORBIDDEN_PUBLIC_KEY_PATTERN = /(?:SECRET|PASSWORD|PRIVATE_KEY|INTERNAL_TOKEN|SIGNING_KEY|WXPAY_|APPSTORE_|SERVICE_ROLE)/i
const SERVER_ONLY_SECRETS = [
  'NUXT_APP_SECRET',
  'NUXT_SESSION_PASSWORD',
  'NUXT_REWARD_CLAIM_RATE_TICKET_SECRET',
  'ACCOUNT_API_INTERNAL_TOKEN',
  'SSO_TICKET_PRIVATE_KEY',
  'SSO_IDENTITY_SIGNING_KEY',
  'WXPAY_PRIVATE_KEY',
  'APPSTORE_PRIVATE_KEY',
]
const CLOUDBASE_ONLY_KEYS = [
  'WXPAY_PRIVATE_KEY',
  'WXPAY_API_V3_KEY',
  'APPSTORE_PRIVATE_KEY',
  'SSO_TICKET_PRIVATE_KEY',
  'SSO_IDENTITY_SIGNING_KEY',
]

function collectSourceFiles(directory, extensions = new Set(['.ts', '.js', '.mjs', '.vue'])) {
  if (!existsSync(directory))
    return []
  const files = []
  for (const entry of readdirSync(directory)) {
    if (entry === 'node_modules' || entry === 'dist' || entry === '.nuxt' || entry === '.output')
      continue
    const fullPath = join(directory, entry)
    const stat = statSync(fullPath)
    if (stat.isDirectory())
      files.push(...collectSourceFiles(fullPath, extensions))
    else if ([...extensions].some(ext => entry.endsWith(ext)))
      files.push(fullPath)
  }
  return files
}

describe('repository architectural invariants', () => {
  it('excludes @nuxt/content so EdgeOne keeps Nitro SSR and /api/* routes active', async () => {
    const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'))
    const config = await loadNuxtConfig({ cwd: ROOT })
    const moduleNames = (config.modules || []).map(entry => Array.isArray(entry) ? entry[0] : entry)

    expect(pkg.dependencies).not.toHaveProperty('@nuxt/content')
    expect(pkg.devDependencies).not.toHaveProperty('@nuxt/content')
    expect(moduleNames).not.toContain('@nuxt/content')
  })

  it('has no top-level functions/ directory that collides with EdgeOne Edge Functions', () => {
    expect(existsSync(resolve(ROOT, 'functions'))).toBe(false)
  })

  it('has no retired cloudfunctions/ directory', () => {
    expect(existsSync(resolve(ROOT, 'cloudfunctions'))).toBe(false)
  })

  it('keeps root and workspace packages private', () => {
    const rootPkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'))
    expect(rootPkg.private).toBe(true)

    const packagesDir = resolve(ROOT, 'packages')
    for (const entry of readdirSync(packagesDir)) {
      const manifestPath = resolve(packagesDir, entry, 'package.json')
      if (!existsSync(manifestPath))
        continue
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
      expect(manifest.private, `packages/${entry}/package.json must stay private`).toBe(true)
    }
  })

  it('never exposes server secrets in runtimeConfig.public or NUXT_PUBLIC_* env keys', async () => {
    const config = await loadNuxtConfig({ cwd: ROOT })
    const publicKeys = Object.keys(config.runtimeConfig?.public || {})
    for (const key of publicKeys)
      expect(key, `runtimeConfig.public.${key} looks like a secret`).not.toMatch(FORBIDDEN_PUBLIC_KEY_PATTERN)

    const envExample = readFileSync(resolve(ROOT, '.env.example'), 'utf8')
    for (const line of envExample.split(/\r?\n/)) {
      const match = line.match(/^\s*(?:#\s*)?(NUXT_PUBLIC_[A-Z0-9_]+)\s*=/)
      if (!match)
        continue
      expect(match[1], `.env.example ${match[1]} looks like a secret`).not.toMatch(FORBIDDEN_PUBLIC_KEY_PATTERN)
    }
  })

  it('keeps server-only secrets out of client app/ and CloudBase signing keys out of Nuxt server/', () => {
    for (const file of collectSourceFiles(resolve(ROOT, 'app'))) {
      const source = readFileSync(file, 'utf8')
      for (const secretName of SERVER_ONLY_SECRETS)
        expect(source, `${file} must not reference ${secretName}`).not.toContain(secretName)
    }

    for (const file of collectSourceFiles(resolve(ROOT, 'server'))) {
      const source = readFileSync(file, 'utf8')
      for (const keyName of CLOUDBASE_ONLY_KEYS)
        expect(source, `${file} must not reference CloudBase key ${keyName}`).not.toContain(keyName)
    }
  })

  it('imports @yunlefun/ui/css before design-tokens.css in app/assets/css/main.css', () => {
    const mainCss = readFileSync(resolve(ROOT, 'app/assets/css/main.css'), 'utf8')
    const uiIndex = mainCss.indexOf('@import \'@yunlefun/ui/css\';')
    const tokensIndex = mainCss.indexOf('@import \'./design-tokens.css\';')

    expect(uiIndex).toBeGreaterThanOrEqual(0)
    expect(tokensIndex).toBeGreaterThan(uiIndex)
  })

  it('removes dead agent boilerplate and rules that caused spurious path probing', () => {
    for (const stalePath of [
      'CODEBUDDY.md',
      '.codebuddy/skills',
      '.codebuddy/rules',
      '.codebuddy/plans',
      'scripts/README.md',
    ]) {
      expect(existsSync(resolve(ROOT, stalePath)), `${stalePath} must stay deleted`).toBe(false)
    }
  })

  it('keeps relative markdown links in root guidance docs resolving to real files', () => {
    for (const docName of ['AGENTS.md', 'README.md', 'CONTRIBUTING.md']) {
      const content = readFileSync(resolve(ROOT, docName), 'utf8')
      for (const [, rawTarget] of content.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
        if (!rawTarget || /^(?:https?:|mailto:|#)/i.test(rawTarget))
          continue
        const cleanTarget = rawTarget.split('#')[0]!.split('?')[0]!
        expect(
          existsSync(resolve(ROOT, cleanTarget)),
          `${docName} contains broken relative link: ${rawTarget}`,
        ).toBe(true)
      }
    }
  })

  it('configures valid https server upstream URLs without trailing slashes or credentials', async () => {
    const config = await loadNuxtConfig({ cwd: ROOT })
    for (const key of ['appsPlatformApiUrl', 'publicContentApiUrl'] as const) {
      const value = String(config.runtimeConfig?.[key] || '')
      const parsed = new URL(value)
      expect(parsed.protocol, `runtimeConfig.${key} must use https:`).toBe('https:')
      expect(parsed.username).toBe('')
      expect(parsed.password).toBe('')
      expect(value.endsWith('/')).toBe(false)
    }
  })
})

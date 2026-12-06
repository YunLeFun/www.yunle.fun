import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const packageManifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
const gateway = readFileSync(new URL('../dev/Caddyfile', import.meta.url), 'utf8')
const launcher = readFileSync(new URL('../scripts/dev-sso-provider.mjs', import.meta.url), 'utf8')

describe('local SSO Provider entrypoint', () => {
  it('runs the existing Provider against the isolated development tenant', () => {
    expect(packageManifest.scripts['dev:sso']).toBe('node scripts/dev-sso-provider.mjs')
    expect(launcher).toContain('const providerOrigin = \'https://www.yunle.localhost:3000\'')
    expect(launcher).toContain('const developmentCloudbaseEnvId = \'yunlefun-dev-0ge03bdod37093d1\'')
    expect(launcher).toContain('NUXT_PUBLIC_SITE_URL: providerOrigin')
    expect(launcher).toContain('NUXT_PUBLIC_CLOUDBASE_ENV_ID: process.env.NUXT_PUBLIC_CLOUDBASE_ENV_ID ?? developmentCloudbaseEnvId')
  })

  it('keeps the public issuer stable while proxying to loopback Nuxt', () => {
    expect(gateway).toContain('https://www.yunle.localhost:3000')
    expect(gateway).toContain('tls internal')
    expect(gateway).toContain('reverse_proxy {$YUNLE_PROVIDER_UPSTREAM:127.0.0.1:3001}')
    expect(gateway).toContain('skip_install_trust')
    expect(launcher).toContain('const upstreamPort = await selectUpstreamPort()')
    expect(launcher).toContain('YUNLE_PROVIDER_UPSTREAM: upstream')
  })
})

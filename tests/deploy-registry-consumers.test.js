import { describe, expect, it, vi } from 'vitest'

import {
  deployRegistryConsumers,
  REGISTRY_CONSUMER_ENVIRONMENTS,
} from '../scripts/deploy-registry-consumers.mjs'

describe('registry consumer deployment', () => {
  it('updates code only for every development authorization-core consumer', () => {
    const build = vi.fn(names => names.map(name => `/artifacts/${name}`))
    const run = vi.fn(() => ({ status: 0 }))

    deployRegistryConsumers('development', { build, env: {}, run })

    expect(REGISTRY_CONSUMER_ENVIRONMENTS.development.functions).toEqual([
      'sso-registry-admin',
      'sso-ticket',
    ])
    expect(build).toHaveBeenCalledWith([
      'sso-registry-admin',
      'sso-ticket',
    ])
    expect(run).toHaveBeenCalledTimes(2)
    for (const [index, functionName] of REGISTRY_CONSUMER_ENVIRONMENTS.development.functions.entries()) {
      expect(run.mock.calls[index][1]).toEqual(expect.arrayContaining([
        'fn',
        'code',
        'update',
        functionName,
        '--dir',
        `/artifacts/${functionName}`,
      ]))
      expect(run.mock.calls[index][1]).not.toContain('deploy')
      expect(run.mock.calls[index][1]).not.toContain('config')
    }
  })

  it('only builds and updates sso-ticket in production, preserving the Shanghai bridge', () => {
    const build = vi.fn(names => names.map(name => `/artifacts/${name}`))
    const run = vi.fn(() => ({ status: 0 }))

    deployRegistryConsumers('production', { build, env: {}, run })

    expect(REGISTRY_CONSUMER_ENVIRONMENTS.production.functions).toEqual(['sso-ticket'])
    expect(build).toHaveBeenCalledExactlyOnceWith(['sso-ticket'])
    expect(run).toHaveBeenCalledExactlyOnceWith('pnpm', [
      '--package=@cloudbase/cli@3.6.4',
      'dlx',
      'tcb',
      '--config-file',
      REGISTRY_CONSUMER_ENVIRONMENTS.production.config,
      'fn',
      'code',
      'update',
      'sso-ticket',
      '--dir',
      '/artifacts/sso-ticket',
      '--json',
    ], expect.any(Object))
  })
})

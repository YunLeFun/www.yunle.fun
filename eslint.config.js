// @ts-check
import antfu from '@antfu/eslint-config'
import nuxt from './.nuxt/eslint.config.mjs'

export default antfu(
  {
    unocss: false,
    formatters: true,
    pnpm: true,
  },
)
  .append(nuxt())
  .overrideRules({
    // Preserve existing formatting and error types when upgrading the shared config.
    'antfu/reasonable-newline': 'off',
    'jsdoc/require-returns-description': 'off',
    'pnpm/yaml-no-unused-catalog-item': 'off',
    'unicorn/prefer-type-error': 'off',
    'vue/v-on-event-hyphenation': 'off',
  })
  // EdgeOne @edgeone/nuxt-pages triggers static fallback whenever @nuxt/content is detected, breaking Nitro SSR /api/* routes.
  .append({
    rules: {
      'no-restricted-imports': ['error', {
        paths: [{
          name: '@nuxt/content',
          message: '@nuxt/content triggers EdgeOne static fallback and disables Nitro SSR /api/* routes; use @nuxtjs/mdc + app/data/*.ts instead.',
        }],
      }],
    },
  })
  // Enforce client vs server/cloudfunction secret boundary in browser code.
  .append({
    files: ['app/**/*.{ts,tsx,js,mjs,vue}'],
    rules: {
      'no-restricted-imports': ['error', {
        paths: [
          {
            name: '@nuxt/content',
            message: '@nuxt/content triggers EdgeOne static fallback and disables Nitro SSR /api/* routes; use @nuxtjs/mdc + app/data/*.ts instead.',
          },
          {
            name: '@cloudbase/node-sdk',
            message: 'Browser code must not import @cloudbase/node-sdk; keep server SDKs inside CloudBase cloudfunctions or server routes.',
          },
        ],
        patterns: [
          {
            group: ['~~/server/**', '~/server/**', '../server/**', '../../server/**', '../../../server/**', '**/cloudfunctions/**'],
            message: 'Client code must not import server internals or cloudfunctions directly.',
          },
        ],
      }],
    },
  })

# AGENTS.md

Irreducible project boundaries not fully enforced by lint/tests:

- **Cross-repo ownership**: `account-api`, `services/ai-runtime`, and `services/storage-service` live in `YunLeFun/api`. Never recreate them here, and never hand-edit exported snapshots (`server/vendor/account-api/**`, `scripts/membership-access.lock.json`).
- **SSO / OAuth Client Authority**: OAuth 2.1 / Device Grant client registration lives in `YunLeFun/api` (`services/auth`, `https://auth.yunle.fun`). Legacy `packages/authorization-core/src/generated/*` snapshots have been retired; keep `app/config/sso-explorer.ts` aligned with `GET /v1/auth/clients` without registering wildcard `*.yunle.fun` callbacks.
- **Serverless vs Nuxt boundary**: Auth, wallet, orders, payment callbacks, and CloudBase keys (`WXPAY_*`, `APPSTORE_*`, `SSO_*_PRIVATE_KEY`) belong only in `cloudfunctions/`. Nuxt `server/` (EdgeOne Nitro `node-server`, never `nuxt generate`) only serves SEO, caches, lightweight forms, and proxies. Keep `/auth/callback` client-only.
- **Proxy & error semantics**: Upstream proxies must validate `http:`/`https:` base URLs, use bounded timeouts, never forward raw user cookies/internal errors, and distinguish missing config (`503`), explicit empty/not-found (`404`), and upstream failure (`502`).
- **Auth & enumeration safety**: Email auto-signup is intentionally disabled (`AutoSignUpWithProviderUser: FALSE` + `shouldCreateUser: false`). Login/OTP errors must use neutral Chinese UX without leaking account existence or raw provider `message`/`helpMessage`.
- **Production safety**: `main` deploys to EdgeOne Pages (primary) and Cloudflare Pages (preview). Never deploy to production CloudBase (`yunlefun-8g7ybcxc7345c490`) or overwrite the Shanghai `desktop-auth` bridge without explicit maintainer approval.
- **Checks**: Run targeted `vitest`/`eslint` during iteration, and `pnpm lint`, `pnpm typecheck`, `pnpm test` (`pnpm build` when touching Nuxt build/routing config).

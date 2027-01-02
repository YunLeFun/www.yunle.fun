# 云乐坊

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

云乐坊（[www.yunle.fun](https://www.yunle.fun)）主站仓库，包含 Nuxt 4 全栈应用与共享服务端工具包。

## 技术栈

- Nuxt 4、Vue 3、Nuxt UI 4、Tailwind CSS v4、`@yunlefun/ui`
- pnpm workspace（`packages/lifecycle-notifier`、`packages/shortlink-http`、`packages/transactional-email`）
- 统一认证与业务服务对接 `YunLeFun/api`（`@yunlefun/auth` OAuth 2.1 + `api.yunle.fun`），前端由 EdgeOne Pages（Nitro `node-server` 主部署）/ Cloudflare Pages（兼容预览）托管

## 本地开发

要求 Node.js 22.22.3+（或 24.15+ / 26+）与 pnpm 11：

```bash
corepack enable
pnpm install
cp .env.example .env.local
pnpm dev
```

常用脚本见 `package.json`（`dev`、`build`、`lint`、`typecheck`、`test`）。只有 `NUXT_PUBLIC_*` 变量允许进入浏览器；其他密钥只保存在本地忽略文件或平台 Secret 中。

## 关键边界

- 账户、支付、存储与 AI Runtime 等后端服务位于 `YunLeFun/api`，跨仓同步快照文件（`server/vendor/account-api/**` 等）勿手改。
- 统一认证（OAuth 2.1 / Device Grant）客户端注册位于 `YunLeFun/api`（`services/auth`、`https://auth.yunle.fun`），本仓 `app/config/sso-explorer.ts` 保持与之对齐。
- 网站由 EdgeOne Pages 运行 `pnpm build`（Nitro `node-server`）主部署，Cloudflare Pages 用于兼容预览；`cloudfunctions/` 已退役。

## 文档与指标

- [设计实现与迁移](./docs/design-system.md) — 材质分工、公共 Token 与 `@yunlefun/ui` 接入约定
- [指标与获客归因说明](./docs/metrics.md) — 已落地归因机制、埋点缺口、核心指标与脱敏红线
- [Stitch Loop 接入指南](./docs/stitch-loop.md) — 自动化 Loop 范围、推荐目标与 PR Review Gate

## 参与贡献与许可

提交代码前请阅读 [CONTRIBUTING.md](./CONTRIBUTING.md)，安全漏洞请按 [SECURITY.md](./SECURITY.md) 私下报告。[MIT](./LICENSE) © YunLeFun contributors

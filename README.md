# 云乐坊

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

云乐坊（[www.yunle.fun](https://www.yunle.fun)）主站仓库，包含 Nuxt 4 全栈应用、CloudBase 云函数与 `@yunlefun/authorization-core` 授权核心。

## 技术栈

- Nuxt 4、Vue 3、Nuxt UI 4、Tailwind CSS v4、`@yunlefun/ui`
- pnpm workspace（`packages/authorization-core`）
- 腾讯云 CloudBase（Auth、NoSQL、云函数）与 EdgeOne Pages（Nitro `node-server` 主部署）/ Cloudflare Pages（兼容预览）

## 本地开发

要求 Node.js 22.22.3+（或 24.15+ / 26+）与 pnpm 11：

```bash
corepack enable
pnpm install
cp .env.example .env.local
pnpm dev
```

常用脚本见 `package.json`（`dev`、`build`、`lint`、`typecheck`、`test`、`build:authorization-core`）。只有 `NUXT_PUBLIC_*` 变量允许进入浏览器；其他密钥只保存在本地忽略文件或平台 Secret 中。

## 关键边界

- 账户服务（`account-api`）与 AI Runtime 位于 `YunLeFun/api`，跨仓共享代码通过同步脚本更新，勿手改。
- `packages/authorization-core/src/generated/*-{registry,release}.json` 由签名发布链路生成，勿手改。
- 网站由 EdgeOne Pages 运行 `pnpm build`（Nitro `node-server`）；CloudBase 云函数需显式通过 `scripts/deploy-function.mjs` 或 `scripts/deploy-registry-consumers.mjs` 发布，禁止覆盖上海 `desktop-auth` 桥接函数。

## 参与贡献与许可

提交代码前请阅读 [CONTRIBUTING.md](./CONTRIBUTING.md)，安全漏洞请按 [SECURITY.md](./SECURITY.md) 私下报告。[MIT](./LICENSE) © YunLeFun contributors

# 贡献指南

1. 使用 Node.js 22+ 与 pnpm 11，从 `main` 创建短生命周期分支，复制 `.env.example` 为 `.env.local`（仅填 development 凭据，禁止提交真实密钥）。
2. 提交前运行 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`；为行为变更补充成功与拒绝路径回归测试。
3. 使用 ESM、严格 TypeScript、单引号与无分号风格，提交遵循 Conventional Commits。
4. OAuth 2.1 客户端与权限策略统一由 `YunLeFun/api`（`https://auth.yunle.fun`）维护，禁止未经授权触碰生产环境凭据或数据库。

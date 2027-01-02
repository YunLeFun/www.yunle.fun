# Stitch Loop 接入指南

本文件定义 `YunLeFun/www.yunle.fun` 接入 Google Labs **Stitch Loop** 的试点作用域、推荐 Loops、硬性边界与 PR Review Gate。指标定义详见 [指标与获客归因说明](./metrics.md)，视觉规范详见 [设计实现与迁移](./design-system.md)。

> 当前状态：**已启用**（2027-01-02 已核验云端 Workspace、4 个活跃 `CREATE_SUGGESTIONS` Loop 并补齐指标/护栏 Context）。
>
> - **Workspace**：`www.yunle.fun`（`workspaces/f6b8f885-4e3f-481d-9aa7-22ce2b958412`，组织 `YunLeFun`，仓库 `YunLeFun/www.yunle.fun`）
> - **活跃 Loops**：`cmYQqR1Aruw`（Security，health `+2`）、`PoOHPJMPLjo`（Performance，health `-2`）、`hjdLz2xT-xI`（Accessibility，health `-2`）、`-ZB3StCQxn4`（Product Excellence，health `-1`）
> - **已上传 Context**：`7b0a77da-0f40-429f-8a26-e44f4b8e78e5`（`repo-metrics-and-guardrails`）

## 1. 定位与试点范围

`YunLeFun/www.yunle.fun` 是单一纯 Nuxt 4 + EdgeOne Nitro `node-server` Web 仓库，无多端原生代码干扰，构建快、PR 边界清晰，是最轻量、低风险的 Stitch Loop 试点项目。

**允许范围**

- `app/` 页面、组件、样式、无障碍与性能优化（遵循 `docs/design-system.md`）。
- SEO 元数据、`docs/` 文档与 `tests/` 单元测试。

**禁止边界（Guardrails，对齐 `AGENTS.md`）**

- 禁止在 Nuxt `app/` 或 `server/` 中重建属于 `YunLeFun/api` 的后端职责（账户、钱包、订单、支付回调、签名密钥 `WXPAY_*` / `APPSTORE_*` / `SSO_*_PRIVATE_KEY`；`cloudfunctions/` 已退役）。
- 禁止手改跨仓导出快照：`server/vendor/account-api/**` 与 `scripts/membership-access.lock.json`。
- 禁止将 `/auth/callback` 改为 SSR，禁止将主部署模式改为 `nuxt generate`。
- 禁止破坏 `docs/design-system.md` 的「纸艺剧场 × 晴空光影」材质分工（悬浮层 Liquid Glass vs 舞台层实色卡纸，舞台卡片不加 `backdrop-filter`）与 `@yunlefun/ui` 共享令牌。
- 禁止削弱上游代理安全边界（`http:`/`https:` 校验、有界超时、不透传原始 Cookie 或内部错误、`503`/`404`/`502` 语义）。
- 禁止改变认证防枚举策略（保持中性中文提示与禁止邮箱自动注册）。

## 2. 推荐开启的 Loops（控制在 2–3 个，互不重叠）

1. **Evergreen Loops（立即可跑）**
   - **Security**：代理校验、XSS / URL 清洗、客户端环境变量泄漏与依赖漏洞检查。
   - **Latency**：首屏 JS 体积、水合性能、图片/纹理与 EdgeOne Nitro SSR 响应耗时。
   - **Accessibility**：对比度、焦点环、语义控件、移动抽屉与弹窗 44px 点击区域、`prefers-reduced-motion` 收平。
2. **Custom Loop（主站探索与注册转化）**
   - Objective 建议表述：
     > Improve information clarity, navigation flow, and visual/interaction polish across public and auth journeys (`/`, `/apps`, `/pricing`, `/login`, `/signup`) while strictly following `docs/design-system.md` (Paper Theater × Clear Sky material boundaries and `@yunlefun/ui` tokens), preserving `/auth/callback` client-only rendering, and maintaining neutral non-enumerating auth UX.
3. **可选原型模板**：`ui-prototyping`（用于在 Stitch Canvas 评审首页、应用发现与定价页方案）。

## 3. 日常查询与管理命令

> 注：在 Stitch CLI `v0.14.2` 中，若高层命令 `stitch find workspaces` / `stitch status --flow=loop` 返回 `HTTP 404`，请改用以下 `stitch api`（`v2alpha`）命令配合 `STITCH_API_KEY` 直接操作。在 zsh 中引用含冒号路径时须加花括号（如 `"workspaces/${WS}:addRepository"`）。

```bash
WS="f6b8f885-4e3f-481d-9aa7-22ce2b958412"

# 查看当前 Workspace、Loops、Contexts 与 Insights
stitch api "workspaces/${WS}" --format json
stitch api "workspaces/${WS}/goals" --format json
stitch api "workspaces/${WS}/contexts" --format json
stitch api "workspaces/${WS}/insights" --format json
```

## 4. PR Review Gate

所有由 Stitch Loop 发起的 PR 均须经过人工审批，**禁止自动合并**：

- **必过检查**：
  - `pnpm lint`
  - `pnpm typecheck`
  - `pnpm test`
  - 触及 Nuxt 构建、路由、EdgeOne 配置时加跑 `pnpm build`（含 `verify-edgeone-client-shells.mjs`）。
- **视觉验收**：凡涉及 UI 改动，须附同场景、同视口（桌面端与 `390px` 移动端）的改版前后对比截图，并核对明暗主题。
- **边界核对**：确认未触碰 `server/vendor/account-api/**`、`scripts/membership-access.lock.json` 与 `/auth/callback` CSR 约定；确认 `AcquisitionOutcomeLog` 与认证防枚举逻辑未被削弱。
- **提交规范**：PR 标题与提交信息统一使用英文 Conventional Commits。

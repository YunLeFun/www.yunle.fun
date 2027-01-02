# 指标与获客归因说明

本文件汇总云乐坊主站（`www.yunle.fun`）当前已落地的观测/归因能力、现有缺口、以及供 Stitch Loop 与日常迭代共用的核心指标和反指标。

## 1. 现状盘点（已落地 vs 待补齐）

### 已落地

- **获客与注册归因**：
  - 实现文件：`app/plugins/acquisition.client.ts`、`app/utils/acquisition.ts`、`app/utils/acquisition-storage.ts`、`app/utils/acquisition-pending.ts`、`app/utils/acquisition-retry.ts`
  - 单测：`tests/acquisition.test.ts`
  - 口径说明：
    - `firstTouch` 保存在 `localStorage`（有效期 30 天），`registerTouch` 保存在 `sessionStorage`（每次文档进入更新，SPA 内有新 UTM 的普通导航更新注册时来源，不复用 `document.referrer`）。
    - 仅采集落地域名、路径、外部 `referrer` 域名及白名单参数 `utm_source`、`utm_medium`、`utm_campaign`，自动排除自有域名（如 `yunle.fun`、`cms.yunle.fun`）及查询参数/hash/凭证。
    - 写入可靠性：单次超时 `ACQUISITION_WRITE_TIMEOUT_MS = 1500ms`，最多重试 `ACQUISITION_MAX_ATTEMPTS` 次（退避上限 `2000ms`、`10000ms` + full jitter），窗口期 30 分钟，结果通过结构化 `AcquisitionOutcomeLog` 记录（含 `surface: 'website'`、`trigger`、`outcome`、`attempts`、`statusCode`、`late`）。
- **SEO 索引推送**：
  - `scripts/indexnow.mjs` 与 `.github/workflows/indexnow.yml`（随内容/页面更新主动通知搜索引擎）。

### 当前缺口（诚实标明）

主站目前**尚未接入**：

- 页面级行为分析工具（如 Microsoft Clarity）。
- 前端实时性能 / 错误监控 RUM（如腾讯云 RUM / Web Vitals 上报）。

因此在补齐前，转化类优化需结合后端注册归因导出数据，以及构建期 / Lighthouse 性能与无障碍审计运行。后续建议优先补齐以下事件埋点：

| 建议事件名                                  | 触发位置                                             | 用途                                  |
| ------------------------------------------- | ---------------------------------------------------- | ------------------------------------- |
| `click_boarding_pass_apps`                  | 首页 `HomeBoardingPass` 进入 `/apps`                 | 衡量首页核心品牌入口回流              |
| `click_pricing_signup`                      | `/pricing` 方案卡片跳转 `/signup`                    | 衡量定价页到注册意图转化              |
| `auth_flow_started` / `auth_flow_completed` | `/login`、`/signup` 发起与完成（不区分账号是否存在） | 衡量认证流程完成率与流失环节          |
| `web_vitals`（LCP / INP / CLS）             | 客户端异步采集（不阻塞首屏）                         | 衡量 EdgeOne Nitro SSR 与首屏动画性能 |

## 2. 核心指标与反指标

| 维度             | 指标                                                                    | 衡量重点                                                                  | 目标方向   |
| ---------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------- | ---------- |
| 首屏与 SSR 性能  | LCP / INP / CLS、EdgeOne Nitro TTFB                                     | 页面渲染速度、水合开销、纸艺云景动画合成层开销                            | 持续降低   |
| 无障碍与触控体验 | 对比度、键盘焦点环、手机端 `>= 44px` 点击热区、`prefers-reduced-motion` | 公开页面与表单、弹窗的可达性（对齐 [设计实现与迁移](./design-system.md)） | 零 P1 缺陷 |
| 获客归因可靠性   | `AcquisitionOutcomeLog` 成功率、超时率、重试耗尽率                      | 注册来源在认证跳转与弱网下的稳定落库                                      | 提高成功率 |
| 核心路径转化     | `/` → `/apps`、`/pricing` → `/signup`、`/login` 与 `/signup` 完成率     | 公开访客向应用探索与账号注册的自然流转（待补埋点）                        | 持续改善   |

## 3. 反指标与安全 / 隐私红线

任何性能优化、文案调整或埋点补齐都不得突破以下底线：

- **防账号枚举与错误脱敏**：邮箱自动注册已刻意关闭（`AutoSignUpWithProviderUser: FALSE` + `shouldCreateUser: false`）；登录与 OTP 错误必须保持中性中文提示，禁止暴露账号是否存在或透出原始 provider `message` / `helpMessage`。
- **归因与日志脱敏**：禁止将 `code`、`state`、`token`、完整 URL query/hash、原始 Cookie 或用户密码写入来源记录或上报日志；无参数/无外部 referrer 时保持来源未知，不得强行断言为直接访问。
- **凭据边界**：仅允许 `NUXT_PUBLIC_*` 变量进入客户端构建产物，禁止将后端签名密钥或内部 token 暴露给浏览器。
- **代理语义**：Nuxt `server/` 上游代理必须保持 `http:` / `https:` URL 校验、有界超时，以及 `503`（缺配置）、`404`（显式空/不存在）、`502`（上游失败）的错误区分。

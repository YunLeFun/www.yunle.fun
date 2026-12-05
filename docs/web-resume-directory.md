# Web Resume 简历目录和回收站交接

> 迁移说明：自托管文件服务与简历目录迁移/试跑脚本（原 `packages/storage-service` 与 `scripts/resume-directory-migrate.mjs`）已迁至 `YunLeFun/api` 仓库 `services/storage-service/` 统一维护。

Drive 的 Web Resume BFF 验证会话并取得原始 UID，负责保存计划、版本冲突副本、改名、回收站和恢复。原数据位于上海 `yunlefun-8g7ybcxc7345c490/web_resume_documents`，YAML 字节、预留和配额由 `user-storage-api` 维护。2026-12-03 核实原 `web-resume-storage-sweeper` 包 SHA-256 为 `ea773815405c1111d9d06752ba82063a5da539e28482c4816cf57851eaa3b470`，每小时 :45 由 `webResumeStorageSweepHourly` 触发，一次最多 20 条。它使用受限内部令牌调用原文件函数的 `sweepWebResumeTrash`。同日上海只读事务连续两次扫描目录，均为零条。

## 上海回收站时钟

12 月 3 日 09:21（北京时间），上海已完成停用、恢复、再次停用演练。函数及其专用内部身份保留，定时器 `webResumeStorageSweepHourly` 的最终状态为 `CLOSE`。当时上海目录权限为 `ADMINONLY`，连续两次计数为零，`user_storage_files` 中归属 Web Resume 或类型为 `resume` 的全部状态记录也为零。08:45 最后一次定时调用及下游文件函数均已成功返回，扫描、删除、延期和错误计数均为零。

Drive 正式域和 EdgeOne 当时可访问的 4 个已发布版本均返回文档同步关闭；其余 68 个历史版本地址返回平台 404。登录仍可用。`NUXT_WEB_RESUME_ENABLED` 单独控制文档保存、上传完成、改名、删除和恢复；这些路由在验证会话及访问存储之前检查开关。旧浏览器标签页也必须经过相同的服务端入口。常规 CloudBase 部署清单省略该函数的 `triggers`，使发布新代码时继续保留现场的时钟状态。

**恢复上海清理。** 在重新开放上海文档写入或发布可写的历史版本前，先读回定时器状态、名称、限定版本与原 cron，再对现有触发器调用腾讯云 `UpdateTriggerStatus`。地域为 `ap-shanghai`、命名空间为 `yunlefun-8g7ybcxc7345c490`、函数为 `web-resume-storage-sweeper`，`TriggerName=webResumeStorageSweepHourly`、`Type=timer`、`Qualifier=$LATEST`、`Enable=OPEN`。用 `ListTriggers` 核实 `Enable=1` 及 cron `0 45 * * * * *`，再检查下一次 :45 的调用与下游返回。未来如果广州目录已接管，以当前唯一写方为准，先验收广州 worker，再开放对应文档写入口。SSO 登录有独立开关。[腾讯云触发器启停接口](https://cloud.tencent.com/document/api/583/89800)

原包和完整触发器配置以 Restic 标签 `web-resume-timer` 加密归档。恢复点 `3b98dd02f792907fcdb94f742785be790ca40e2bb1e3335e2c7ea7d5084ef1ed` 的 `/web-resume-sweeper/original.tar.gz` 已经异机读回，文件 SHA-256 为 `2fbc4e980ebe6bb3acbfdc7daafabc0ebc698bb65e693f44d6cd351e89b547f2`。

## 预置和影子验证

1. 在同一广州文件数据库创建独立普通角色 `file_service_resume_worker`。运维可以创建同名普通 LOGIN，或预置 NOLOGIN 组并仅授予专用运行账号。该账号无需文件 API、GC、COS 或会员凭据。schema owner 顺序安装 `packages/storage-service/resume-directory.sql` 和 `resume-worker.sql`，无需 CREATEROLE。保留文件服务原有专用 API 和物理 GC 身份。
2. 运维环境使用 PostgreSQL 18 的 `PGHOST`、`PGDATABASE`、`PGUSER`、受限密码文件和验证 CA 的 TLS 配置。迁移 CLI 还需原函数使用的 `@cloudbase/node-sdk`，短期腾讯身份由 `FILE_REPLAY_CAM_FILE` 或本机 tccli 默认凭据文件载入。用私有目录和 `umask 077` 保存归档，另加密备份并验证恢复。CLI 输出的 EJSON 归档含用户数据。
3. `node scripts/resume-directory-migrate.mjs --capture-shadow "$TRIAL_GENERATION" > shadow.json` 双读源目录完整 EJSON，`TRIAL_GENERATION` 为本次新建 UUID。将文件作为 stdin 分别传给 `--seed-plan` 与 `--seed-apply`。复刷时提供上次已导入归档作为额外参数。导入核验源字符串 ID、UID、业务版本及规范摘要。影子归档以 `frozen_source=false` 入库，数据库拒绝启写。
4. 广州文件 API 增加精确的 `POST /v1/resume-documents`。为该端点和 BFF 分配独立随机令牌 `WEB_RESUME_DIRECTORY_TOKEN` / `NUXT_WEB_RESUME_DOCUMENTS_TOKEN`。服务依据 Web Resume 专用委托核实账号状态，再把原 UID 绑定到本次数据库事务。目录 API 使用所有者 RLS、原文档 ID 和原始业务版本，UUIDv7 revision 用于 CAS。BFF 只接受配置的 HTTPS 或本机测试端点。
5. 广州文件读取继续使用原广州只读委托。未来完整文件服务的 BFF 凭据分别为广州 `WEB_RESUME_STORAGE_WRITER_TOKEN`、`DRIVE_STORAGE_WRITER_TOKEN`，对应 Drive BFF 的 `NUXT_WEB_RESUME_STORAGE_WRITER_TOKEN`、`NUXT_DRIVE_ASSET_STORAGE_WRITER_TOKEN`。SVG worker 的对应变量为 `DRIVE_ASSET_STORAGE_WRITER_TOKEN`。所有广州目录、读、写凭据按应用、用途独立，与上海委托分离。切换前保管凭据并删除构建环境中的秘密，部署运行时才注入。源端调用继续用原来的 SDK 和原 INTERNAL_TOKEN。

## 交接顺序

1. 备份两端文件目录、配额、简历目录及当前程序和配置，核验所有调用方。在当前写方仍是上海时先为该租户建立共享源栅栏并保持 open，所有仍可服务的旧 Drive BFF 版本启用 `NUXT_WEB_RESUME_DOCUMENT_FENCE=required`。核验线上一次正常元数据写增加相同代的 `resumeAdmissions`，记录并排空待替换旧版本和旧标签页发起的服务端请求。
2. 在约定窗口停用旧简历定时器并排空最后一次触发以及仍在执行的下游函数。使用 `scripts/file-source-fence.py freeze`、`wait` 并核验同代回执。等待区间至少是最大的函数执行上限加最大的已签 PUT 有效期（审计时 120+600 秒）。若 BFF 或代理执行上限更长，单独等到旧请求完成。复查旧上传预留、已在进行的 PUT/分片及旧桶与独立桶的对象与哈希。
3. 使用此次已冻结代的 `--capture "$GENERATION" > final.json`，再运行 seed-plan / seed-apply，均带先前影子归档。独立归档和验证文件元数据、配额、物理文件以及回退包。记录 `resume_control` 的 source_digest、generation、frozen_source 和目标独立私有桶及地域。仅在 shadow 模式由 owner 填写 private_bucket/private_region，确认与文件 API 和 GC 真实 COS 配置一致。
4. 核验认证入口、目录精确路径、文件完整服务地址以及两种 BFF 专用委托，并分别验证错令牌、错 UID 和禁用账号。把 BFF 设置为 `NUXT_WEB_RESUME_DOCUMENTS_URL` 和 `NUXT_WEB_RESUME_STORAGE_URL`。两份 writer 控制应在同一 PostgreSQL 事务按冻结代核对并置 writer。目录写、认领和结算均受文件及目录两道门控。源端保持冻结。以合成资料验证保存、确认、重试、冲突副本、改名、下载、移入回收站及恢复，然后监测普通账号真实浏览器读回。
5. 确认上海旧 timer 停止后，才用广州文件服务镜像、专用 PG 登录及 `WEB_RESUME_DIRECTORY_GENERATION`，执行一次 `node packages/storage-service/resume-sweep.mjs`（镜像工作目录为 `/app/packages/storage-service` 时执行 `node resume-sweep.mjs`）。输出仅有计数。核对演练资料后，再按原每小时 :45 配置一个调度。部署代码或 DDL 本身不会启动调度。纯只读迁移期间保留上海时钟。

## 清理与回退

回收站保留 30 天。PG 函数以 SKIP LOCKED 认领到期且已删除的简历或租约已过期的 purging 行。每次生成不可预测的新租约，15 分钟过期，旧请求无法结算。结算函数从租约推导 UID，只接受代与租约。它在同一个事务校核目录 slot、当前预留、应用、所有者、独立桶、地域及 COS 对象完整定位，检测其它仍在用的同键文件，然后更新文件状态、按当前账实扣减 usedBytes、写物理清理队列并移除目录。会员权益字段保持原值，由实时权威读取时刷新。清理队列保留一小时覆盖最长旧 PUT。源数据缺定位、预留未结算、共享对象或配额异常会推迟一小时，保留资料供核验。意外进程终止后由租约超时恢复。对象字节由原有独立 GC 执行。

回退时暂停广州清理及 BFF 新写，等在途请求完成。在同一事务将文件、简历目录切为 shadow 并确认，保持上海冻结，导出文件反向包以及 `node scripts/resume-directory-migrate.mjs --return < final.json > return.json`。读取回退包顶层 sha256，在持有同一广州库连接和上海短期身份的受限运维机执行 `--restore-plan "$DIGEST" < return.json`，核对后执行 `--restore-apply "$DIGEST" < return.json`。命令持广州共享模式锁，从原冻结基线和整个原生日志重算回退包，逐行比对原 BSON，再以单个上海事务写回并核对结果。失去回执时重跑同包。若记录规模超过源事务容量，保留冻结并扩展和实测分批回放后再开源写。原生文件与配额需独立执行其反向回放，并从原上海下载逻辑核验物理对象、签名及未处理的 GC。核验两项回执、清理队列与真实下载后，先恢复 BFF 的源端配置，再按既有步骤 reopen 并仅恢复上海时钟。

隔离演练命令为 `bash packages/storage-service/trial.sh`。它用 PostgreSQL 18 导入非空旧记录，验证并发和故障续跑、跨账号隔离、文件结算，进行 pg_dump/pg_restore，再从恢复库核验旧 BSON 类型和最终回放摘要。

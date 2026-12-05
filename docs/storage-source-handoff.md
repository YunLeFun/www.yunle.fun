# 账号文件旧写入交接

> 迁移说明：自托管文件服务与回放/迁移脚本（原 `packages/storage-service` 与 `scripts/file-replay`）已迁至 `YunLeFun/api` 仓库 `services/storage-service/` 统一维护。

旧版 `user-storage-api` 共享一套文件、配额和私有对象。预留、确认、重命名和删除直接修改状态，查询配额、列表、下载也可能更新配额或处理过期预留。切换时应冻结整个旧文件路由，在广州已有的 `file_service.control` 开启 writer 前排空。独立会员只读授权入口及变更来源应按会员迁移手册单独核对。

## 调用链

| 调用方             | 旧入口与切换点                                                                                                                                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Saier 项目及笔刷库 | 浏览器可按旧函数名直接调用。2026-12-03 公网页面的 `saierFilesApi` 为空，发行源码保留 `user-storage-api`。切换须配置并发布 Saier 自托管文件端点，再用真实客户端验证授权与签名 PUT 请求头。                     |
| Drive 素材         | Drive BFF 以 `invokeForDriveAsset` 委托，`NUXT_DRIVE_ASSET_STORAGE_URL` 选择广州 HTTPS 入口。                                                                                                                 |
| Web Resume         | 发行提交 `e56147c` 中的同域 `/api` 代理指向 Drive 的 `/api/v1/web-resume`。Drive BFF 使用 `invokeForWebResume`，`NUXT_WEB_RESUME_STORAGE_URL` 选择广州。项目、软删除、恢复和其他简历业务表仍由各自 BFF 管理。 |
| 回收站任务         | 上海私有 `web-resume-storage-sweeper` 调用 `sweepWebResumeTrash` 删除文件、释放配额并更新目录。源目录为空，时钟已暂停。文档恢复写入前核验唯一清理方。[启停步骤](./web-resume-directory.md#上海回收站时钟)     |
| 其他旧版调用方     | 已发布浏览器标签页、SDK 和原函数名重试仍可能到达上海。关闭旧端后它们收到维护错误；旧端保持冻结到明确回退或完成退役。                                                                                          |

Drive 提交 `cc0809f` 的两个 URL 均优先于函数名，HTTP 请求失败时直接返回错误。在上面两个私有环境变量未核对前，源码支持切换不能证明部署已经切换。核对活动包、所有版本与别名、函数直调、数据库写权限及任何额外能写上述集合的管理员任务。

## 准入与停写

上海正式 ZIP 为 `55c0ba46ed9c4003f609727b309e690f4474c488a416025382820accd7a852d4`，其业务 router、storage 与 COS 签名器和当前工作树有差异。兼容构包在原 ZIP 末尾增加独立 handler、准入和只读投影，按全部原文件的名称、权限、大小和原始字节核对清单。其余事件委派给原 `index.main`，包括旧版签名器和现有客户端上传约定。

在包含两份已审查投影的同一 checkout 中，以 `python3 scripts/file_source_package.py original.zip guarded.zip` 构建签发包。新 SCF handler 为 `source-entry.main`。独立路径 `/storage-source-read` 的 HTTP 请求仅可按各自凭据访问两种只读投影；其他 HTTP 请求直接拒绝。

常规旧版本保持既有处理方式。交接版本的 CloudBase 入口配置环境变量 `FILE_STORAGE_SOURCE_FENCE=required` 后，每个通过身份/委托校验的旧文件调用都须先原子更新同一条开放记录。冻结和准入以同一文档串行化；关停后新请求无法再进入文件或 COS 操作。广州服务调用共享 router 时不注入旧端钩子。控制集合仅管理员可读写。

1. 在上海目标租户创建专用集合，然后在仍运行旧版本时初始化控制文档。初始化记录源函数的超时和已签 PUT 的有效期。操作前核实当前包使用已审查的 COS 签名器，同时排除此前仍有更长时限的版本、别名或签名入口。有历史长签名时先按其上限排空。
2. 保留现有四类 COS/账号/委托/清理配置，发布带准入的 `user-storage-api`，将 `FILE_STORAGE_SOURCE_FENCE` 明确设置为 `required`，并纳入后续所有活动发布的配置。演练一次开放模式，核对 `admissions` 在真实调用后增加。窗口内固定该配置、函数版本、TTL 和路由。
3. 在迁移窗口暂停定时清理及其他旧写入口，按实际返回的 generation 冻结。工具核实唯一版本、别名路由、实际函数超时、签名 TTL、required 模式，以及云上原业务清单、附加 handler、准入和只读模块与当前检出的版本一致。每次模式变更生成新代号，旧命令不能覆盖更新后的状态。

```bash
tenant=yunlefun-8g7ybcxc7345c490
tccli tcb CreateTable --region ap-shanghai --EnvId "$tenant" --TableName storage_migration_control \
  --PermissionInfo '{"AclTag":"ADMINONLY","EnvId":"yunlefun-8g7ybcxc7345c490"}'
python3 scripts/file-source-fence.py init
python3 scripts/file-source-fence.py inspect
python3 scripts/file-source-fence.py freeze OPEN_GENERATION
python3 scripts/file-source-fence.py wait FROZEN_GENERATION
```

`wait` 从确认关停起等待完整的调用超时加签名 PUT 有效期，期间中断可以重跑。此前上海为 120 秒调用超时、默认 600 秒 PUT，需至少 720 秒。30 分钟文件预留与 COS 链接有各自的有效期。完成后核实部署、控制记录和准入计数，标记 `expiredGeneration`。这时旧链接已不能新建 PUT 请求。仍须在对象侧核实已开始的上传完成，逐对象核对大小、ETag 和字节，对最终对象清单执行独立归档/恢复。取得双扫一致的最终元数据快照，并按[文件服务导入和回退流程](../packages/storage-service/README.md)验证广州影子；确认没有旧写入后再交接。

## 重新开放旧端

先关闭广州 writer 并排空事务与对象删除任务，保存完整数据库、变更流水和对象备份。若广州曾接受写入，须把线上文件、配额及物理对象回补至旧端，逐 UID 核对，然后验证客户端能访问回补后的对象。原 `legacyQuotaId` 对应的是旧配额文档键。旧端已连续冻结且核验完成后使用当前 `FROZEN_GENERATION` 执行 `python3 scripts/file-source-fence.py reopen FROZEN_GENERATION`。恢复旧路由和原定时任务后复查业务流量。冻结期间停用准入变量或发布未带准入的旧包会绕过冻结，需重新核验、排空和取数。

### 保存 BSON 基线并回补文件与配额

运维命令使用 `@cloudbase/node-sdk` 的服务端事务和原始 Extended JSON 字段，沿用上海租户。使用已安装在 `cloudfunctions/user-storage-api` 的 SDK，或通过 `NODE_PATH` 指向运维工作区安装的 `@cloudbase/node-sdk@3.18.3`。默认读取本机已登录的腾讯云 CLI 临时凭据，也可由 `FILE_REPLAY_CAM_FILE` 指定受保护的临时凭据文件。使用 `tccli sts GetCallerIdentity` 刷新并核对当前会话；业务容器独立部署。

切换前，在冻结并排空后保存与广州种子完全对应的类型归档，并将其与原始种子一起加密备份。程序在同一源事务内比较全部文件和配额。用户与文档键保持原字符串形式。命令的 `--probe` 模式仅读取两个集合的行数与键类型并回滚，可在冻结前验证事务入口。

```sh
umask 077
node scripts/file-replay/cloudbase.mjs --probe
node scripts/file-replay/cloudbase.mjs --capture FROZEN_GENERATION < frozen-source.json > typed-source.json
```

回退时先完成[广州回放包导出](../packages/storage-service/README.md#导出旧系统回放包)、备份、独立副本演练和 COS 核对。用下列命令规划变更。返回的 `digest` 绑定了 BSON 基线及广州回放包，`pending` 是尚未应用的事务数。

```sh
node scripts/file-replay/cloudbase.mjs --plan typed-source.json < replay.json
node scripts/file-replay/cloudbase.mjs --apply typed-source.json PLAN_DIGEST < replay.json
```

应用前会逐项核对冻结代和完整源状态，包括未改业务文档。进入应用阶段后，开放旧端的命令会检查同一控制行的进度。每个广州事务都在一个上海数据库事务内比较原始 BSON 前像、应用并读回全部变更，同时记录已完成的序号。全部目标文档再次读回校验后，控制行的 `fileReplay.status` 才变为 `verified`。连接中断后以同一归档和摘要重试。若检测到类型、内容或冻结代变化，先核对对应源数据和备份。

未变的数字保留原 int32、int64 或 double；原 int64 即使数值很小也保留宽度。新整数按范围选择 int32 或 int64，变更原 int32 超过其范围时提升到 int64。协议仅接受能无损投影到现有文件 API 的整数。类型归档、回放包和回执分别用于核对源 BSON、数据库变更和恢复进度。对象字节及 `pendingDeletions` 依照现有 COS 恢复流程独立验收，之后才开放旧端。

修复下载位置之前的上海原包按配置将普通文件读写指向 `7975-yunlefun-8g7ybcxc7345c490-1325586649`，Drive 素材使用独立桶。广州后续写入独立私桶后，按原业务类型、旧包实际使用的 provider、原键逐一比对回退对象清单。对旧端不能直接读取的新对象，从独立备份复制到旧路由的准确桶和键，读回核验大小、ETag、SHA-256。重复复制遇到同名目标时先比对完整内容。恢复旧入口之前，用旧客户端验证实际下载，保留新旧对象至回退验收结束。

回退使用经核验的上海 ZIP 及其 COS 签名器。已安装下文下载修复的环境应核对修复版摘要，并按存量记录明确的对象位置实读。若要发布新版函数包，先用画板、Drive、Web Resume 的真实客户端验收普通请求、旧标签页、已签 PUT 的全部请求头及成功下载；会员和账号投影也要对照当前线上行为。

`bash scripts/file-replay/mongo-trial.sh` 在临时 MongoDB 副本集运行真实跨文档事务，覆盖整组回滚、提交回执丢失后的续跑、类型被改、旧端解冻、增删文档和重复执行。

## 上海存量文件的下载位置

上海普通预留使用 `7975-yunlefun-8g7ybcxc7345c490-1325586649`；现存画板项目与笔刷库的目录记录指向 `ap-shanghai` 的 `yunlefun-private-1325586649`。2026-12-03 下载修复基于当时的兼容包。构包保留上海原 ZIP 内所有文件，从原有 index、router 和 storage 派生只用于下载的入口。其余操作继续调用原 `index.main`。

旧路由完成身份和业务准入后，下载逻辑从同一次读取的 active 记录绑定所有者、对象键、应用和预留范围。显式 COS 桶限上述两桶，地域限 `ap-shanghai`；有 `objectKey` 或 `cos://` 引用时核对一致性。缺少明确桶或 COS 引用的旧记录仍按原普通或素材规则读取。签名 GET 与内联文本读取共用同一对象位置。上传签名、预留、确认和现有客户端请求头沿用各自原代码。

线上记录的只读差分把配额与账号写入隔离在内存，下载调用使用实际对象。2 个 Saier 文件在旧包返回 404；候选的签名下载、内联 UTF-8 内容与独立 COS 读取的 SHA-256 均一致。2 个 Drive 素材在两个版本的字节均一致。广州以试验键在独立桶签发上传后，候选下载路径也通过字节核对，清理试验键后 HEAD 返回 404。正式用户前端登录后的下载另行验收。

旧函数的删除和清理仍按原路径选桶；双桶存量可能残留对象。涉及清理时先核对目录定位、引用、保留期与对象清单。恢复或发布普通源码前须验证现有目录的下载位置，以及不同客户端预签 PUT 的请求头和回退边界。

专项恢复点 `5dfddea0a623ce443fae2bba5224e6082b398730a9fdfa027ae904c83ce3a119` 中的 `/storage-source/download-bucket-release.tar.gz` 已完整读回校验，归档 SHA-256 为 `b0300edc775bf432dfe3199c3347cb07e471a2958e013a4e0e9eb850cbf1dd0c`。用安全临时目录解包，`release.zip` SHA-256 为 `bf91e6e4d7446437c726251182f8fda87fb8afe3a6acff3c630e836565d65310`；`before.zip` 为 `2ceaf4d1627e3de4ebe64a54c78f7784cfb40461e7f0794e95ef24f9a806efee`，还有部署前环境、网关登记和差分程序。两个包均使用 `source-entry.main`。代码回退先复核当前 ZIP、环境与网关是否仍为本次记录，再以 SCF UpdateFunctionCode 还原 `before.zip` 并保留现有环境；函数回报 Active 后下载核对摘要和常规鉴权。回退该修复会恢复两个 Saier 存量文件的旧下载故障。

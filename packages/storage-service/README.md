# 自托管文件服务

`POST /v1/storage` 接受现有 user-storage-api 的 JSON action，返回相同的业务数据结构。入口覆盖配额、文件列表、上传预留、确认、下载、画板项目重命名和删除。Drive 与 Web Resume 原有的应用委托和文件类型限制继续生效。调用方收到上传链接后，使用返回的 method 和全部 headers 执行 PUT，然后用同一个 reservationId 确认。调用方如需在首个预留响应丢失时重试，应自行生成并复用 reservationId。省略时由 PostgreSQL 18 生成 UUIDv7。

## 部署

从仓库根目录构建镜像。

```sh
docker build -f packages/storage-service/Dockerfile -t yunlefun/storage-service:local .
```

1. 准备独立 PostgreSQL 18 数据库，撤销 PUBLIC 的 CONNECT 权限。在托管实例控制面分别创建普通账号 `file_service_api` 和 `file_service_gc`，数据库所有者使用第三个普通账号。自行管理角色时，可由角色管理员在集群中执行一次 `roles.sql`，再给两个专用 LOGIN 分别授予对应角色。只给各自需要的账号授予文件库 CONNECT。以数据库所有者执行 `psql -X -v ON_ERROR_STOP=1 -f packages/storage-service/schema.sql`。随后在 shadow 执行 `packages/storage-service/membership-authority.sql`。已有文件库只需应用这份升级脚本。所有者只需在本库建表，两个运行角色彼此独立，均无建库、建角色、复制、超级用户或绕过 RLS 的权限。
2. 从 YunLeFun/api 的 `deploy/migration/file-catalog/source.mjs --export` 把完整快照经受保护的标准输入管道交给本包的 `node seed.mjs`。导出端需要 Node 26 和已获授权的源环境。导入端使用 schema 所有者连接。数据包括私有文件元数据、配额、会员与原 UID，避免把快照写到终端或 CI 日志。导入会复核校验和、条数、身份和每个用户的已用及预留字节。首次导入逐行读回核对，完成后处于 shadow 模式。同一快照可重复提交。已初始化的影子库需要刷新时，使用下文的排练与应用命令。
3. 启动 API 的 `node server.mjs` 和独立清理进程的 `node server.mjs --gc`。传入各自的数据库与 COS 运行身份。API 默认监听 8080。先经内网调用，再按验收批次开放客户端。数据库远程连接校验证书和主机身份。
4. 给自托管授权服务登记文件资源的 audience、`files:read`、`files:write` 和各客户端的准确回调地址。使用 Drive 或 Web Resume 服务端委托时，还须使 `drive-storage` 或 `web-resume-storage` 能在账号服务查询对应用户状态。

| 配置                                                                        | 用途                                                                                                                                                    |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PGHOST、PGPORT、PGDATABASE、PGUSER、PGPASSWORD 或 PGPASSFILE、PGSSLROOTCERT | 应用专属数据库、运行角色和信任的 CA                                                                                                                     |
| PRIVATE_COS_BUCKET、PRIVATE_COS_REGION                                      | 独立私有用户文件桶及其地域                                                                                                                              |
| ASSET_PRIVATE_COS_BUCKET                                                    | Drive 素材所在的私有桶，可与 PRIVATE_COS_BUCKET 共用同一个独立桶                                                                                        |
| COS_SESSION_FILE                                                            | 只读挂载的临时凭据 JSON，字段为 TmpSecretId、TmpSecretKey、Token、ExpiredTime（Unix 秒）。签发方在到期前原子替换文件，预留有效期须超过上传链接的 600 秒 |
| AUTH_ISSUER、STORAGE_AUDIENCE、STORAGE_CLIENT_IDS                           | EdDSA 签发方、文件资源 audience、准入的 OAuth client ID（逗号分隔）                                                                                     |
| AUTH_STATUS_URL、AUTH_STATUS_SECRET                                         | 内部账号状态端点及 Bearer 密钥。每次按原 UID 和 client ID 核对                                                                                          |
| DRIVE_STORAGE_INTERNAL_TOKEN、WEB_RESUME_STORAGE_INTERNAL_TOKEN             | 各自应用持有的独立服务端密钥，至少 32 字节                                                                                                              |
| STORAGE_WEB_ORIGINS                                                         | 浏览器来源白名单，按逗号分隔                                                                                                                            |
| HOST、PORT                                                                  | API 监听地址及端口                                                                                                                                      |

桶保持私有且未启用版本控制，桶策略和对象 ACL 也须保持私有。运行身份读取桶 ACL 与版本配置；API 仅需在各自允许的 `user-storage/` 范围读取和写入对象，清理进程持有对应范围的删除权限。配置浏览器 PUT 所需的 CORS 来源、Content-Type 和 x-cos-forbid-overwrite 请求头。上传链接签名包含禁止覆盖条件。旧 Drive 素材按已验证归属的数据库记录选择配置内的桶和地域。缺失的历史桶会返回 503。新素材进入 ASSET_PRIVATE_COS_BUCKET 指定的桶。两个配置指向同一个独立桶时，素材继续使用 asset 队列，按原 UID、应用和预留编号隔离对象键。素材确认时校验源 ETag，复制到不可由客户端上传的键，再校验内容类型、文件头、尺寸与 SHA-256。核对重试、删除及回退时须保留相关对象备份。

## 切换与回退

shadow 可供鉴权读取，计算中产生的预留过期或配额变更在请求结束时回滚。新写入收到 503，清理进程暂停。切换前冻结旧写入，包括后台任务和此前签发的上传链接，取最终快照、核对独立对象、校验会员有效期及配额，并完成数据库与对象恢复。把动态会员更新接入同一数据库，验证真实客户端传全部签名头、下载旧对象、权限拒绝与来源策略。Drive 共享授权和 Web Resume 回收站定时任务由各自业务单独迁移。

最终快照变化时，先把广州影子库的最新备份恢复到隔离 PostgreSQL 18。使用相同版本的数据库和导入工具，把冻结旧写入后取得的完整快照分别管道输入以下两个命令。

1. 连接隔离恢复库执行 `node seed.mjs --plan-refresh`。它在事务内替换文件、配额和会员，验证每条记录、配额合计和已有文件 UUID，随后回滚。输出的 `plan` 绑定旧库的全部业务原文、文件 UUID 和新旧来源摘要。输出 `current: true` 表示逐项验证后已与来源一致。
2. 连接广州影子库执行 `node seed.mjs --apply-refresh <plan>`。输入与排练相同的冻结快照。若排练已返回 `current: true`，在广州执行 `--plan-refresh` 并确认也返回 `current: true`。刷新保留原文件的 UUID，只给新增文件生成 UUIDv7，同时移除源端已删除的记录。文件、配额、会员与来源摘要在同一事务内提交。重复提交相同快照会重新核对原文并返回 `current: true`。
3. 两个命令均要求目标处于 shadow 且变更日志和对象删除队列均为空。已有写入历史时应按回退流程核对。源或目标变化导致摘要不符时，重新取备份和最终快照，回到隔离环境排练。刷新只涉及数据库元数据；按最终清单独立核对并恢复 COS 对象字节。

先按下文选择已验收的实时会员源。单一写入方就绪后，由所有者执行 `UPDATE file_service.control SET mode='writer' WHERE singleton` 并切流。切换会等待在途文件事务与清理操作。文件和配额在同一事务内更新，删除操作提交后入队，签名 PUT 到期后再次回收。轮询删除队列中超过重试窗口的任务并核查对应 COS 权限。

回退先停止客户端新写入，由所有者将 mode 更新为 shadow，等待在途写入结束。保护数据库转储、独立对象及切换以来的变更。按事务核对 `file_service.changes` 中的前后值，将已提交的文件、对象及配额变化回补旧系统，保留历史配额文档的 legacyQuotaId 映射。核验对象字节和每位用户的已用与预留余额后，才能恢复旧写入。恢复数据库时先断开两个进程，在隔离库恢复并置为 shadow，再进行应用验证。

### 导出旧系统回放包

保留切写时导入广州的完整 `source.mjs --export` 原始快照和上海冻结时的 BSON 类型归档。需要回退时，将广州文件库置为 shadow 并保护数据库转储、COS 对象和未完成的回收任务。使用上海 `file-source-fence.py inspect` 返回的当前控制记录核对冻结代，确认该代的旧调用及签名上传准入已排空。以能读取全部文件、配额及变更日志的数据库所有者连接广州，配置与导入时相同的 PG 环境变量。

```sh
umask 077
out=$(mktemp ./file-replay.json.XXXXXXXX)
if ! node packages/storage-service/replay-export.mjs --gate frozen-gate.json < frozen-source.json > "$out"; then
  rm -f "$out"
  exit 1
fi
printf '%s\n' "$out"
```

导出器持有写方切换锁并核对基线摘要。从原始文件、配额出发，按原事务应用每条 before/after 记录，核对全部最终文档、每个原 UID 的已用与预留字节。历史配额的 `_id` 从 `legacyQuotaId` 还原；文件的原业务键保留。归档记录源租户、冻结代、基线摘要、最终两集合摘要、各个事务和待处置的对象队列。PostgreSQL 事务号和日志序号以十进制字符串保存；已回滚事务可能留下序号空档。文件与配额集合按原业务键的 UTF-8 字节排序，对象字段递归排序后生成 SHA-256。

恢复后，用同一份基线和冻结代再次导出并比对整个包的 `sha256`。上海应用回放前再次读取当前冻结代，先在隔离副本核对 CAS、原始 BSON 类型和对象字节。消费端按 `transactions` 顺序在单个事务内应用该组全部变更，以原始文档前像和持久回执确认重试；未改字段保留 BSON 类型。最后核对两集合的 `finalDigest`、对象内容和 `pendingDeletions`，再恢复旧写方。

## 会员配额交接与回退

广州文件库维护每个 UID 的已用字节、预留、加购和赠送额度。免费基础配额为 100 MiB，有效会员为 1 GiB。上海文件服务原来只按文档键 `user_memberships.doc(uid)` 读会员，再取付费截止与有效 Play 访问截止中的较晚值。配额查询和上传预留在实时源升级、续费、到期或撤销后重新计算。降级时保留已有文件、预留和附加额度。

1. 在保留上海会员结算期间，仅向原 `user-storage-api` 的专用 HTTPS 路由配置 `FILE_MEMBERSHIP_READ_TOKEN`，向广州 API 配置相同的 `STORAGE_MEMBERSHIP_SHANGHAI_TOKEN` 与准确的 `STORAGE_MEMBERSHIP_SHANGHAI_URL`。使用独立随机密钥，至少 32 字节，按现有服务秘钥方式注入。该身份只读文件配额所需的等级和有效截止。核实专用请求头能够穿过网关，并禁用该路由的请求头、请求体和返回体日志。源函数校验实际运行租户及精确 UID。
2. 在停写的文件库备份并排练恢复，安装 `membership-authority.sql` 和兼容的广州 API/清理进程。安装后默认 `shadow/snapshot`，旧快照可用于比较。用所有者执行 `UPDATE file_service.control SET membership_source='shanghai' WHERE singleton AND mode='shadow'`。在内网用已授权样本比对免费、付费、Play、到期和附加额度，并验证权威拒绝或不可用时配额请求返回 503。shadow 文件事务仍然回滚。生产排练及实际切流应保留文件和对象恢复凭证。
3. 完成旧写端排空、最终源核对及真实对象写删验收后再打开 writer。运行角色无法读取会员快照原表，数据库拒绝以 snapshot 打开 writer。上海端点或凭据失败时，新配额决定返回 503，可重试，文件保留。每次文件事务仅复用该次已确认的会员决定，跨事务重新查询；网络途中的到期会在计算配额时重新核对。会员变更和广州文件写入分属两个系统，已按旧规则完成的预留保留原结果。
4. 广州会员服务完成支付及 Play 权益交接后，可实现同一协议，并以 `authority=native` 标明独立来源。为它配置 `STORAGE_MEMBERSHIP_NATIVE_URL` 与独立的 `STORAGE_MEMBERSHIP_NATIVE_TOKEN`。先关写回 shadow，等待在途事务释放锁，再把 `membership_source` 切到 `native`，比对后开写。需要回退且上海仍持有当前完整权益时，按同一方式回到 `shanghai`。权威不完整时保持 shadow，先恢复权益数据和上游写入。shadow/snapshot 只用于核查，切回上海的文件写端还须依照前述文件与配额变更回放流程。备份恢复后先在隔离库置 shadow，再接入当前经核验的会员源。

服务间请求为带 Bearer 的 HTTPS POST，专用头 `X-Yunle-Storage-Membership` 与请求 JSON 的 `contract` 均为 `file-quota-membership/v1`。请求只含 `contract, uid, nonce`，nonce 由调用方每次随机生成。响应原样带回三者，以及 `tenant, authority, membership`。确认无会员时 `membership` 为 null，否则仅含 `expireAt, level`。来源、请求标识或字段不符、超时、重定向和不完整查询都会使该决定失效。当前仓库提供上海权威实现；广州独立会员权威须待权益交接。

## Drive 和 Web Resume 的账号限制

默认由签发器的私有账号状态端点确认所有请求。旧客户端迁移期间，可在文件 API 同时配置 `STORAGE_DELEGATE_STATUS_SHANGHAI_URL` 和 `STORAGE_DELEGATE_STATUS_SHANGHAI_TOKEN`。仅通过原 Drive 或 Web Resume 服务委托校验的请求会查询上海。直接 OAuth 文件读取和写入仍逐次查询签发器。两种状态来源均无法确认时，相应请求返回 503。

上海 `user-storage-api` 的 HTTP 读取分支使用独立的 `FILE_DELEGATE_STATUS_READ_TOKEN`，只把原服务的账号封禁、注销和活动状态投影为当前请求的允许或拒绝。凭据使用独立生成的至少 32 字节随机值。广州的请求绑定委托客户端、原 UID 和一次性随机数，不缓存判定。上海到账号服务的内部密钥由原函数持有。与文件客户端和会员投影共用网关时，分别校验凭据和请求头。账号权威迁入广州后，先独立核对签发器对这两个委托客户端的状态，再移除上述两个广州配置并重建文件 API。移交前回退应用版本时同步恢复对应凭据和状态端点。

## 验证

`bash packages/storage-service/trial.sh` 在临时 PostgreSQL 18 容器中运行 HTTP、受限角色、对象清理、并发配额及恢复测试。默认使用合成数据和内存对象存储。可通过标准输入传完整快照并加 `--snapshot`，或配置测试授权的私有 COS 并加 `--live-cos`。真实 COS 演练使用随机合成 UID，在同一测试桶中执行普通文件、简历和 Drive 委托，只清理本次生成的确切对象键。分别通过 COS_SESSION_FILE 和 COS_GC_SESSION_FILE 配置 API 与清理身份的临时凭据。演练身份签发器与账号状态端点均为本地测试实例。

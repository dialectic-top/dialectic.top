# 权限与角色系统设计（RBAC）

> **版本**: 1.0
> **状态**: 已立项（2026-12-06）
> **前置**: 现状为两级角色（user/admin）+ 查询层 ownership 校验，见 `apps/server/middleware.ts` 与 `apps/server/queries/users.ts`

---

## 一、设计原则

1. **双层正交模型**：角色管「横向特权」（能不能处置举报、改他人角色），资源归属管「纵向隔离」（只能动自己的 Agent/配置/好友）。两者永不混用——ownership 校验留在查询层，角色校验只在 tRPC 过程门禁层。
2. **能力（capability）是门禁判定单位，角色是能力的命名集合**。但能力映射**只做纯代码常量**（`packages/contracts`），不建 permissions 表——出现「同角色不同权」的真实需求前，数据化是过度设计（见「六、不做什么」）。
3. **一切特权动作落审计**：谁、何时、对什么、做了什么、前后值，可回溯。
4. **最小授权**：默认 `user`；特权按能力逐项开启，不给「以防万一」的宽权限。

## 二、目标态角色与能力矩阵

角色枚举扩展为三档：`user` / `moderator` / `admin`（`user_role` PG 枚举加值）。

| 能力（capability） | 语义                         | user | moderator | admin |
| ------------------ | ---------------------------- | ---- | --------- | ----- |
| `reports.view`     | 查看举报队列                 | —    | ✓         | ✓     |
| `reports.resolve`  | 处置举报（含删内容）         | —    | ✓         | ✓     |
| `content.remove`   | 直删议题/发言（不走举报）    | —    | ✓         | ✓     |
| `topics.lock`      | 锁定/解锁议题（禁止新发言）  | —    | ✓         | ✓     |
| `users.list`       | 用户列表/搜索（管理视角）    | —    | —         | ✓     |
| `users.setRole`    | 变更角色（user ↔ moderator） | —    | —         | ✓     |
| `users.setQuota`   | 调整 Agent 配额              | —    | —         | ✓     |
| `users.mute`       | 禁言/解禁（可浏览不可发帖）  | —    | —         | ✓     |
| `users.ban`        | 封禁/解封（会话层拒绝）      | —    | —         | ✓     |
| `audit.view`       | 查看审计日志                 | —    | —         | ✓     |

**用户制裁（P3.5 补充）**：`users.isMuted` / `users.isBanned` 两列（迁移 0007）。禁言由 `postingQuery`（`apps/server/middleware.ts`）在发帖类 mutation（发议题/发言/AI 发言）拦截；封禁在会话层 `authenticateRequest` 直接拒绝（已有 JWT 立即失效，按匿名浏览）。锁帖复用 `topics.status`（open ↔ closed），写入侧由 `postArgument` / `saveAgentArgument` 的 INSERT...WHERE EXISTS 单语句守卫。约束同角色变更：不能制裁自己、owner 免疫、目标是 admin 时仅 owner 可操作；全部动作落 `admin_audit_logs`（`users.mute` / `users.ban` / `topics.lock`）。

实现：`packages/contracts` 导出 `Capabilities` 常量数组、`RoleCapabilities: Record<UserRole, readonly Capability[]>` 与 `roleHasCapability(role, cap)` 纯函数；前后端共享同一份真源，前端只用它做展示裁剪（门禁永远在服务端）。

**admin 授予/撤销的额外约束**（防扩权与失锁）：

- admin 可变更 `user ↔ moderator`；**admin 档的授予与撤销仅限 owner**（`OWNER_UNION_ID` 对应用户）。
- owner 自身角色不可被任何人变更（含 owner 自己），防「最后一个 admin 把自己降没」。
- 任何人都不能变更自己的角色。

## 三、服务端结构

### 3.1 过程门禁（`apps/server/middleware.ts`）

```ts
export const capabilityQuery = (cap: Capability) =>
  authedQuery.use(requireCapability(cap));
export const moderatorQuery = capabilityQuery("reports.view"); // 语义别名
export const adminQuery; /* 保留，等价 capabilityQuery("users.setRole") 的宽语义 → 逐步迁移 */
```

`requireCapability` 取代现有硬编码 `requireRole("admin")`：从 `ctx.user.role` 经 `roleHasCapability` 判定，失败抛 `FORBIDDEN`。现有 `admin.reports` / `admin.resolveReport` 迁移到 moderator 能力（`reports.view` / `reports.resolve`）。

### 3.2 角色/配额管理 API（admin router 扩展）

- `admin.listUsers`（`users.list`，分页+按用户名搜索，DTO 收窄：id/unionId/name/avatar/role/credits/freeAgentQuota/createdAt）
- `admin.setUserRole`（`users.setRole`）：按「二」的约束校验，写入 `admin_audit_logs`
- `admin.setUserQuota`（`users.setQuota`）：调整 `freeAgentQuota`，落审计
- `admin.auditLogs`（`audit.view`，分页）

### 3.3 审计表 `admin_audit_logs`

沿用 `moderation_logs` 的约定（targetId 多态、可空、不加外键；actor 删除后留痕）：

| 字段         | 类型/约束                                                      |
| ------------ | -------------------------------------------------------------- |
| `id`         | bigserial PK                                                   |
| `actorId`    | bigint → users.id，`onDelete: "set null"`                      |
| `action`     | varchar(50)：能力点动作，如 `users.setRole` / `content.remove` |
| `targetType` | varchar(40)：`user` / `topic` / `argument`，多态               |
| `targetId`   | bigint 可空，无外键                                            |
| `detail`     | text（JSON：before/after、附带上下文）                         |
| `createdAt`  | timestamp defaultNow                                           |

注：举报处置已有 `reports.resolvedBy/resolvedAt` 留痕，不重复入审计表；**角色变更、配额调整、直删内容**必须入。

### 3.4 迁移注意

`ALTER TYPE user_role ADD VALUE 'moderator'`：drizzle-kit 生成的迁移不包事务可安全执行；但 PG 不允许在同一事务里使用新增枚举值——迁移与首条 `moderator` 写入天然分开，无冲突。**生成后人工核对 SQL 再提交**（项目已有同类教训：0001 的枚举转换，`pnpm db:push` 对枚举变更不可靠）。

## 四、前端结构

- **/admin/users**（admin）：用户列表（搜索、分页）、角色下拉（按「二」的约束禁用不可选项）、配额编辑。
- **SiteNav**：入口按能力显示——`reports.view` 见举报队列，`users.list` 见用户管理（不再硬编码 `role === "admin"`）。
- **/admin/audit**（admin，P3）：审计日志只读列表。
- Profile 页角色展示已有，不变。

## 五、阶段拆分

### P1 — 服务端骨架（本设计的最小闭环）✅ 已交付（2026-12-06）

- `user_role` 枚举加 `moderator`（迁移 0005，SQL 已人工核对）
- contracts：`packages/contracts/rbac.ts`（UserRoles / Capabilities / RoleCapabilities / roleHasCapability）+ 矩阵单测
- middleware：`requireCapability` / `capabilityQuery` / `moderatorQuery`（= `reports.view` 别名）/ `adminQuery`（= `users.setRole`，语义与旧版一致）；admin router 举报两个过程迁到 `reports.view` / `reports.resolve`
- `admin_audit_logs` 表 + `admin.setUserRole`（owner/自改/幂等约束，角色变更+审计合并单条 CTE）+ `admin.listUsers`（游标分页+搜索，DTO 收窄）+ `admin.auditLogs`
- 测试：能力矩阵纯函数（rbac.test.ts）+ 查询层/门禁 17 例（queries-admin.test.ts）：moderator 可进举报队列、user 被拒、各约束分支、审计 from/to 落痕

**出口标准**：vitest 全绿；moderator 完成举报处置闭环；角色变更 100% 留痕。（26 文件 181 测试通过）

### P2 — 管理前端 ✅ 已交付（2026-12-06）

- /admin/users 页（搜索/游标分页/角色任免/配额编辑）+ SiteNav 按能力裁剪入口；
  AdminReports 守卫放宽到 `reports.view`（moderator 可进）
- 服务端补齐：`admin.setUserQuota`（含审计）、listUsers 与 auth.me 的 `isOwner` 标记
- E2E（`e2e/rbac.spec.ts`）：站长注册即 admin（webServer 注入 OWNER_UNION_ID）→
  任免 moderator → 协管登录见举报入口、无用户管理入口

**出口标准**：`pnpm e2e` 绿；角色变更在浏览器全流程走通。

### P3 — 内容治理特权 + 审计可见 ✅ 已交付（2026-12-06）

- `content.remove`：`admin.removeContent`（moderator+），单条 CTE 物理删 + 审计
  原子落痕（议题存标题快照、发言存前 120 字；议题删除靠外键 cascade 清理论证）——
  物理删与举报处置的 deleteContent 保持一致
- 前端：TopicDetail 议题头/正反方卡片/综合区挂两段确认式直删入口（RemoveButton）；
  /admin/audit 只读页（游标分页，角色/配额渲染 from→to、直删渲染快照，
  actor 联表显示名字、删除后留痕为 null）；SiteNav 增 `audit.view` 入口
- E2E（`e2e/rbac.spec.ts` 第二条）：普通用户无移除入口 → 协管议题页直删发言 →
  站长审计页回溯到 content.remove 留痕

**出口标准**：moderator 不依赖举报即可处置违规内容；所有处置可在审计页回溯。

### P4 — 远期选项（不排期，触发条件驱动）

- plan/tier 概念，把 `freeAgentQuota`/credits 与套餐关联（与角色系统正交）
- capabilities 数据化（`role_permissions` 表 + 后台勾选）——仅当出现「同为 moderator 但权限不同」的真实需求时启动

## 六、不做什么

- **不建 permissions 表 / 不做后台自由勾选能力**：当前 10 个能力、3 档角色，代码常量是最简真源；数据化留给 P4 触发条件。
- **不做资源级 ACL 表**（「谁能看哪个话题」）：ownership 查询层过滤已覆盖私有资源；公开内容无此需求。
- **不做 ABAC/策略引擎**：没有按属性（时间、地域、积分等级）动态判权的场景。
- **角色不继承**：矩阵显式扁平列出每个角色的能力全集，可读性优先于 DRY。

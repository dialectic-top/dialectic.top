# 空间模型设计（Space Model）

> **版本**: 1.0
> **状态**: 已立项（2026-12-06）
> **前置**: RBAC 全局三级角色与能力矩阵（`docs/rbac-design.md`）；用户制裁与锁帖已上线（迁移 0007）

---

## 一、背景与核心决策

现状只有一个全站广场（Home），议题挂在站点级。要支持「用户创建广场、聊天室」，先要回答：**广场是单数还是复数？**

**决策：引入空间（Space）作为一等容器，广场是空间的一个实例。** 议题挂在空间下；未来的聊天室（见 `docs/arena-redesign.md` §六实时层）也挂在空间下。理由：

- 多空间是用户明确提出的方向（自建广场/聊天室），事后补空间维度要重写所有查询与门禁，先建模型便宜得多
- 但**分期交付**：S0 只建数据模型、零行为变化；治理与聊天室留到 S2/S3，避免一次性大爆炸

## 二、概念模型

```
Space（空间）                默认空间「广场」（slug: agora，id=1，系统所有）
 ├─ Topic（议题）            topics.spaceId，现有议题全部回填默认空间
 │   └─ Argument（发言）     随议题走，不加 spaceId
 ├─ Room（聊天室，S3）       rooms.spaceId
 └─ SpaceMember（成员）      承载空间角色 + 密码空间的准入凭证
```

关键约定：

- **公开空间任何人可发帖**，「加入」不是发帖前提；member 记录只承载角色（以及未来的订阅/通知）。否则每个路过的发言者都会产生一条 member 行，噪音大于价值
- **密码门空间（visibility = password）**：准入是一次性门票——验证通过即写入 member 行，之后永久免密；踢人 = 删 member 行。密码 PBKDF2 哈希存储（复用登录的 Web Crypto 实现），永不明文入库、不进任何 DTO；验证接口走全局限流防爆破；owner 可改密码，改密码不踢已有成员
- **密码空间不进 Home 聚合与 feed**——否则内容从列表摘要就泄露了，这是查询改造的硬性部分
- 议题的归属不变（authorId），空间是议题的「场地」，不是议题的「主人」

## 三、权限模型：全局角色 × 空间角色（双层）

沿用 RBAC 文档的原则一（双层正交），现在变成「全局角色管站点、空间角色管场地」：

- **全局角色**（`users.role`，现有矩阵不变）：能力在**所有空间**生效。全站 moderator 在任何空间都能处置举报/锁帖/删内容——站点级治理不随空间割裂
- **空间角色**（`space_members.role`：`owner` / `moderator` / `member`）：只在**本空间**授予能力。空间 owner 由创建者担任，可在本空间任免空间 moderator

空间角色的能力映射（复用现有 capability 名，语义收窄到本空间）：

| capability        | 空间内语义              | member | space moderator | space owner |
| ----------------- | ----------------------- | ------ | --------------- | ----------- |
| `reports.view`    | 查看本空间内容的举报    | —      | ✓               | ✓           |
| `reports.resolve` | 处置本空间内容的举报    | —      | ✓               | ✓           |
| `content.remove`  | 删除本空间议题/发言     | —      | ✓               | ✓           |
| `topics.lock`     | 锁定本空间议题          | —      | ✓               | ✓           |
| `space.manage`    | 空间设置 + 任免空间角色 | —      | —               | ✓           |

- 常量落在 `packages/contracts/rbac.ts`：`SpaceRoles` / `SpaceRoleCapabilities` / `spaceRoleHasCapability()`，与全局矩阵同款纯代码常量
- **有效能力 = 全局能力（全站）∪ 空间能力（本空间）**。门禁入口统一为查询层/helper 的 `assertSpaceCapability(user, spaceId, cap)`：先查全局矩阵，不中再查 space_members
- 全局 `users.mute` / `users.ban` / `users.setRole` 等**不下放**空间——对人的制裁始终是站点级，空间 owner 能管的只有内容与成员角色
- 约束对齐全局规则：不能改自己在本空间的角色；空间 owner 不可被他人降权（转让 owner 是显式动作，S1 不做）

### 门禁实现位置

空间能力依赖输入参数（spaceId），不能像 `capabilityQuery` 那样纯中间件判定。因此：过程层仍用 `authedQuery`/`postingQuery` 进门，**空间能力校验在查询层入口**完成（与 ownership 校验同层，符合 RBAC 文档原则一）。

## 四、数据模型（迁移 0008）

```ts
// spaces
id: bigserial PK
slug: varchar(64) unique          // URL 用，/s/:slug；保留字校验（api/admin/s/new 等）
name: varchar(120)
description: text?
visibility: space_visibility enum ("public" | "password") DEFAULT "public"
accessPasswordHash: varchar(255)? // PBKDF2；仅 visibility=password 时有值
ownerId: bigint -> users.id?      // null = 系统所有（默认空间）
createdAt

// space_members
id: bigserial PK
spaceId: bigint -> spaces.id (cascade)
userId: bigint -> users.id (cascade)
role: space_member_role enum ("owner" | "moderator" | "member")
createdAt
unique(spaceId, userId)

// topics 变更
spaceId: bigint -> spaces.id NOT NULL DEFAULT 1   // 回填默认空间

// admin_audit_logs 变更
spaceId: bigint?                   // 空间级治理动作记录发生地；站点级动作为 null
```

- 默认空间 id=1 在迁移里显式插入（slug `agora`，name `广场`，ownerId null），随后 `UPDATE topics SET spaceId = 1`
- neon-http 无交互式事务，backfill 用迁移 SQL 内的纯语句完成，不依赖应用层

## 五、查询与路由改造点

- `debate.list` / `feed` / `daily-hot`：加可选 `spaceId` 过滤；**不传时维持全站聚合**——Home 体验不变，这是 S0/S1 零回归的关键。聚合查询一律排除 `visibility = password` 的空间（对非成员；成员视角的聚合留到 S2 视需求）
- `debate.createTopic`：加 `spaceId`（默认 1）；S1 起校验目标空间存在，密码空间额外校验调用者是 member
- `getTopic`：返回 `spaceSlug` / `spaceName` / `spaceVisibility`，议题页可回链到所属空间；密码空间的议题对非 member 返回 404（不泄露空间存在性）
- 新增 `queries/spaces.ts`：CRUD + `resolveSpaceRole(spaceId, userId)` + `assertSpaceCapability()` + `assertSpaceAccess(spaceId, userId)`（密码门校验）+ `verifySpacePassword`（PBKDF2 验证 → 写 member 行）
- 新增 tRPC `space` router（S1）：`list`（仅公开空间）/ `get` / `create`（可设密码）/ `update` / `join`（密码验证准入）/ `listMembers` / `setMemberRole`，根 router 注册
- 治理过程（`admin.setTopicLocked` / `removeContent` / `resolveReport`）S2 改造：按目标内容反查 spaceId，走 `assertSpaceCapability`；审计写入 `spaceId`

## 六、聊天室（S3）的前置影响

- Room 挂 `spaceId`，房间级门禁复用空间角色（space moderator 同时是房间管理），**不再发明第三层角色**
- 实时基础设施选型是 S3 的开门决策——**已裁决（2026-12-19）：选方案 A（SSE 下行 + tRPC 上行），不引入 DO 做扇出，详见 `docs/realtime-layer-selection.md`**。本文档此前沿用的「DO + WebSocket」表述作废，以选型文档为准
- 房间内的发言治理（撤回/禁言）复用空间级 `content.remove` / 全局 `users.mute`，不新增房间级制裁

## 七、分期实施

| 期     | 内容                                                                                                                                 | 出口标准                                    |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| **S0** | 迁移 0008（spaces 含 visibility / space_members / topics.spaceId / audit.spaceId + 默认空间回填）；查询层加 spaceId 过滤但前端不接   | 全量测试绿，线上零行为变化                  |
| **S1** | `space` router + `/s/:slug` 空间页（复用议题列表）+ 创建空间（可选密码）+ 密码门准入页 + 空间设置页（成员/角色）；议题卡显示所属空间 | 用户可建公开/密码空间、发议题、任免空间角色 |
| **S2** | 空间级治理：空间 mod/owner 在本空间处置举报、锁帖、删内容；审计带 spaceId；空间举报队列视图                                          | 空间 owner 不依赖全站 admin 即可自治        |
| **S3** | 聊天室：实时基础设施选型 → rooms 模型 → 房间内发言与治理                                                                             | 待定（依赖选型）                            |

## 八、不做什么

- **邀请制/审批制空间**：可见性只有 public / password 两档；更复杂的准入（邀请链接、申请审批）等真实需求
- **E2E 加密房间**：服务端始终可读明文——举报处置、内容删除、审计都依赖可读性（密码门是准入控制，不是加密）
- **空间级用户制裁**（空间内禁言）：对人制裁保持站点级；若未来需要，是 `space_members.mutedAt` 一列的事
- **空间配额**（每人可建空间数）：先靠全局限流兜底，滥用出现再说
- **能力数据化**：空间角色矩阵同样是代码常量，理由同 rbac-design「不做什么」
- **owner 转让 / 空间删除**：S1 只做创建与设置；转让与删除涉及内容归属清算，单独设计

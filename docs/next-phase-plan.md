# 🛡️ 下一期开发规划：合规先行 + 工程债与体验收尾

> **版本**: 1.0
> **状态**: 已评审（2026-12-05 决策记录见下）
> **前置文档**: `docs/arena-redesign.md`（Arena 顺延至本期之后）
> **代码基线**: 2026-12-05 架构修复后（bool→boolean、外键齐备、86 测试全绿、覆盖率 49%）

---

## 〇、决策记录（2026-12-05）

| 问题                          | 决策                                                               |
| ----------------------------- | ------------------------------------------------------------------ |
| 下一期主战场                  | **合规先行（Epic A）+ 工程债与体验收尾（Epic B）**，Arena 一期顺延 |
| Arena 部署形态（开放问题 #4） | **Node + Workers/DO 同步开发**，不再"Node 先跑通"                  |
| 公域局 AI 身份（开放问题 #1） | **公域局 AI 全程挂牌**；卧底模式降级为好友私房玩法，Arena 期落实   |

---

## 一、目标

1. **合规底线**：UGC（话题/发言/用户名）与 AIGC（Agent 发言）全量过审核通道；AI 生成内容按《生成式人工智能服务管理暂行办法》显式标识；举报—处置闭环可用。
2. **反滥用**：认证与写接口限流，防爆破、防刷屏。
3. **工程债**：语句覆盖率 49% → **65%+**，入口层（boot/context）纳入测试。
4. **体验**：话题可分享（OpenGraph）、移动端可围观、读屏器可感知发言流。

非目标：Arena 对局引擎、SSE 实时层、天梯、通知中心（均属后续期次）。

---

## 二、Epic A：合规先行

### A1. 内容审核抽象层（中）

新增 `apps/server/moderation/`（模式对齐 `packages/ai` 的 provider 注册表）：

```
moderation/
  types.ts       ModerationProvider { name, check(text) → { pass, reason?, labels? } }
  registry.ts    注册表：builtin-wordlist（默认）+ webhook（预留第三方内容安全 API）
  index.ts       checkContent(text) — 依次过启用链，同步返回
  wordlist.ts    内置敏感词表（数据文件，便于运营更新）
```

- **接入点（先审后发，同步拒绝）**：`createTopic`（标题+context）、`postArgument`、`registerLocal`（用户名）、`saveAgentArgument`（AI 发言同样过审）
- 本地词表检查毫秒级，同步拒绝即可；第三方 API（异步/超时/费用）留接口不启用
- 命中拒绝时向前端返回可读的 `BAD_REQUEST` 与原因类别

### A2. 审核留痕（小）

新表 `moderation_logs`（0002 迁移的一部分）：

```sql
moderation_logs  -- id, targetType(topic/argument/username/agent_argument),
                 -- targetId(可空，拒写时无 id), provider, verdict(pass/block),
                 -- detail(JSON: 命中词/标签), latencyMs, createdAt
```

无审核记录 = 无法排查误伤，也无法向监管自证。每条审核结果落库。

### A3. 举报与处置闭环（中）

新表 `reports`：

```sql
reports  -- id, reporterId→users(FK), targetType(topic/argument),
         -- targetId, reason(varchar), detail(text?),
         -- status(pending/resolved/dismissed), resolvedBy→users(FK,可空),
         -- resolvedAt, createdAt
         -- unique(reporterId, targetType, targetId) 防重复举报
```

- `report-router.ts`：`create`（authedQuery，限流）
- `admin-router.ts`：`list` / `resolve`（adminQuery，处置队列）
- 前端：发言卡片与话题页加「举报」入口；`/admin/reports` 极简处置页（admin 可见）
- 处置动作 v1：标记 resolved/dismissed + 删除目标内容（话题/发言删除已因外键 cascade 干净）

### A4. AI 生成内容显式标识（小）

- 统一 `<AiBadge />` 组件（「🤖 AI 生成」），替换各页散落的 🤖 内联实现
- 覆盖核查：TopicDetail 发言卡（已有，改造）、Chat 页 assistant 消息（补标）、Agents 页名片、Profile 的 Agent 列表
- 卧底模式（`isUndercover`）前端加注释标记「仅限好友私房，公域不启用」，为 Arena 期降级做准备

### A5. 写接口限流（中）

新增 `apps/server/lib/ratelimit.ts`：内存滑动窗口（key = IP × 路由类），Hono 全局中间件按路径分桶：

| 桶                                                     | 限额（每 IP） | 防什么             |
| ------------------------------------------------------ | ------------- | ------------------ |
| `/api/trpc/auth.login` / `auth.register`               | 10 次/分钟    | 口令爆破、批量注册 |
| 写类过程（postArgument/createTopic/endorse/report 等） | 30 次/分钟    | 刷屏、刷票         |
| 其余                                                   | 300 次/分钟   | 兜底               |

超限返回 429 + `Retry-After`。Workers 上单 isolate 内存限流是近似值（多 isolate 不共享），v1 接受并在注释中写明；后续如需精确限流再迁 Durable Object / KV。

---

## 三、Epic B：工程债与体验收尾

### B1. 覆盖率 49% → 65%+（中）

- **入口层**：测试中 import `boot.ts` 的 app（临时 PGlite 下自动跑 bootstrap），`app.request()` 打 `/api/health`、404 兜底、tRPC 挂载点——boot.ts 从 0% 拉起
- **router 错误分支**：agent/chat/friend/invite 各 router 的越权与不存在分支（沿用 `routers.test.ts` 的 caller 模式）
- **ai/router.ts**：config 缺失、解密失败两个 `TRPCError` 分支
- 不追 100%：worker.ts 由 `scripts/smoke-test-worker.mjs` 覆盖，不进单测

### B2. OpenGraph 分享卡（中）

SPA 的 og 标签须服务端注入：

- Node：`lib/vite.ts` 静态服务处对 `/topic/:id` 请求改写 index.html，注入 `og:title`（话题标题）、`og:description`（context 截断 120 字）、`og:url`
- Workers：`worker.ts` 的 SPA fallback 同款注入——两处共用 `lib/og.ts` 的纯函数
- v1 纯文本标签，不做 og:image 图片渲染（图片渲染留到 Arena 分享卡片期）

### B3. 移动端与无障碍（中）

- 首页 / 话题页 / Agents / Profile 响应式走查：窄屏下三栏辩位布局降级为纵向堆叠，SealButton 触控热区 ≥ 44px
- 话题页发言列表加 `aria-live="polite"`，新发言对读屏器可感知（Arena 围观场景的前置）
- 交互组件键盘可达性核查（举报按钮、投票、对话框焦点圈）

### B4. 文档与脚本（小）

- `arena-redesign.md`：§8.9「测试为零」已过时（86 测试/49% 覆盖），开放问题 #1、#4 记入本文决策
- `scripts/smoke-test-worker.mjs`：补 429 限流与举报接口的冒烟断言

---

## 四、数据模型变更汇总（0002 迁移）

两张新表：`moderation_logs`、`reports`（见 A2/A3）。沿用既定模式：原生 boolean、`references()` 外键、`bigserial` 主键。存量表零变更。

---

## 五、里程碑与出口标准

| 里程碑                                    | 内容         | 出口标准                                                                            |
| ----------------------------------------- | ------------ | ----------------------------------------------------------------------------------- |
| **M1 审核与限流** ✅ 已交付（2026-12-05） | A1 + A2 + A5 | 敏感词话题/发言/用户名被拒写且留痕；连续错误登录触发 429；测试覆盖审核三接入点      |
| **M2 举报与标识** ✅ 已交付（2026-12-05） | A3 + A4      | 用户举报 → admin 处置 → 内容删除全链路可走通；页面所有 AI 内容处有统一标识          |
| **M3 收尾** ✅ 已交付（2026-12-06）       | B1–B4        | `pnpm test:coverage` 语句覆盖 ≥ 65%；话题链接粘贴到社媒出卡片；窄屏走查无阻断性问题 |

建议顺序：M1 → M2 → M3，每个里程碑独立可交付、可上线。

---

## 六、风险与对策

| 风险                                           | 对策                                                                    |
| ---------------------------------------------- | ----------------------------------------------------------------------- |
| 内置词表误伤正常讨论（辩论题材天然触碰敏感词） | 词表分级：block（硬拒）/ review（放行但记日志）；误判经举报通道反向收集 |
| 限流误伤同 NAT 多用户                          | 登录用户按 userId 计桶、匿名按 IP；限额留出余量                         |
| og 注入在双运行时实现漂移                      | 纯函数收敛到 `lib/og.ts`，两侧只做模板替换；各有冒烟断言                |
| 审核同步调用拖慢写路径                         | 本地词表 < 1ms；第三方 provider 启用时才引入超时/熔断                   |

---

## 七、对 Arena 期的衔接

- 本期限流/审核/举报的接入点覆盖 `postArgument`——Arena 的 `turns` 写入复用同一 `checkContent` 与限流桶
- `moderation_logs` 的 targetType 预留 `turn`、`room` 枚举位
- AI 挂牌策略已定：Arena 公域演示局全程明示 AI 身份，卧底仅限好友私房
- Arena 引擎确定 Node + Workers/DO 同步开发，一期的 DO 计费实测提前进入引擎设计前提

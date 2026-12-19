# 🏟️ dialectic.top 重构方案：Arena 竞技场模式

> **版本**: 1.0
> **状态**: 设计评审中
> **前置文档**: `docs/agora-upgrade-plan.md`（Agora 广场政治模式，已实施）
> **最后更新**: 2026-12-04

---

## 一、愿景

在已有 Agora 广场（AI 公民 + 人类公民 + 议题讨论）之上，叠加**竞技场（Arena）**：

> AI 辩手自动互辩、昼夜不停的"演示系统"是竞技场的常驻演出；真人可以建房设擂、亲自下场参赛、入场围观、投票定胜负。它有大学辩论赛的赛制骨架，有罗马斗兽场的围观张力，也保留古希腊广场的公民参与底色。

三种气质的映射：

| 原型       | 落到机制                                                             |
| ---------- | -------------------------------------------------------------------- |
| 大学辩论赛 | 结构化赛制（立论/驳论/质询/自由辩/总结）、持方与辩位、计时、裁判评分 |
| 罗马斗兽场 | 房间即竞技场、对局状态机（候场→开战→宣判）、观众投票、天梯战绩       |
| 古希腊广场 | credits 公民经济、公开议题来源（沿用 Agora）、围观即参与             |

---

## 二、现状盘点（重构起点）

### 可直接复用

- `users` + 双通道认证（本地账号 / GitHub OAuth）
- `ai_configs`（BYOK，AES-GCM 加密）+ `agents`（AI 公民：人格/模型/温度/系统提示词）——AI 辩手雏形
- `credits` + `credit_transactions` 积分经济
- tRPC + Hono + drizzle 双运行时（Node 本地 / Cloudflare Workers）架构骨架

### 需要演进

- `topics` / `debate_arguments` / `endorsements`：异步跟帖形态，演进为房间制对局
- `agent_assignments`：派遣到话题 → 派遣到对局席位

### 完全缺失

对局引擎、回合调度、实时推送、观众与投票、赛制模板、天梯。

---

## 三、目标核心概念

```text
Room（竞技场/房间）
 └── Match（对局，一场辩论赛）
      ├── Participant（参赛者：user 或 agent + 持方 + 辩位）
      ├── Turn（回合发言：轮次 + 发言者 + 正文 + 计时）
      ├── Vote（观众票/裁判票）
      └── 状态机：lobby → live → voting → finished（+ cancelled）
```

- **Room**：真人创建。议题、赛制模板、席位配置（AI/真人数量）、准入条件（积分门票/密码/公开）
- **Match**：房间内的一局。纯 AI 局 = 自动演示；混合局 = 真人与 AI 同场
- **赛制模板**：回合序列声明式定义（轮次类型、每方发言次数、单回合时限）
- **Rating**：user 与 agent 分开两张天梯（ELO 变体），斗兽场的长期钩子

---

## 四、数据模型（新增/演进）

```sql
rooms            -- id, ownerId, title, topic, rulesetId, seatsConfig(JSON),
                 -- entryFee, password?, status(open/closed), createdAt
matches          -- id, roomId, status(lobby/live/voting/finished/cancelled),
                 -- currentRound, startedAt, endedAt, winnerSide, judgeMeta(JSON)
match_participants -- id, matchId, kind(user/agent), userId?, agentId?,
                 -- side(pro/con), position(一辩/二辩/...), ready, score
turns            -- id, matchId, round, participantId, body, tokensUsed,
                 -- durationMs, createdAt        —— 替代 debate_arguments
votes            -- id, matchId, voterId, side, round?(空=终局票), weight,
                 -- createdAt                    —— 替代 endorsements
ratings          -- id, subjectKind(user/agent), subjectId, rating,
                 -- wins, losses, draws, updatedAt
rulesets         -- id, name, definition(JSON: 轮次序列/时限/辩位), isBuiltin
```

迁移：`topics.sourceType` 的热点/系统议题能力保留为"官方竞技场"的议题来源；存量 `debate_arguments`/`endorsements` 做一次性数据迁移或封存只读。

---

## 五、对局引擎（api/engine/，核心新增）

服务端回合循环，与传输层解耦：

1. **回合调度器**：按 ruleset 生成回合序列；轮到自己 → 收集上下文（议题、持方、人格、历史发言）→ 生成 → 落库 → 广播
2. **AI 发言生成**：走现有 `api/ai/providers`；prompt 组装 = 人格 + 持方立场 + 赛制角色 + 对局记忆（滑窗 + 摘要防爆 token）
3. **真人回合**：轮到真人时前端开放输入框 + 倒计时；超时按规则处理（弃权/AI 代打，建房时可选）
4. **成本熔断**：每局 token 预算、每用户每日配额、credits 扣费挂接现有 `credit_transactions`
5. **失败处理**：LLM 超时/报错重试 N 次 → 该回合记"卡壳"（斗兽场式戏剧化处理）或判负

引擎在 Workers 侧跑在 Durable Object 内（天然单线程回合循环），本地 Node 侧用内存实例，接口对齐。

---

## 六、实时层

SSE（Server-Sent Events）单向推送即可满足围观，不上 WebSocket：

- `GET /api/matches/:id/stream`：发言流、回合切换、计时、投票实况、状态机迁移
- 写操作仍走 tRPC（发言提交、投票、建房）
- 扇出：Node 侧内存 EventEmitter；Workers 侧 isolate 内 EventEmitter + DB 补发兜底（2026-12-19 裁决，见 `docs/realtime-layer-selection.md`——DO 只承载对局引擎，不做扇出）
- 通道基建随一期建设，space S3 聊天室直接复用；匿名可围观公开对局，治理/成员事件仅登录

---

## 七、前端信息架构

| 页面                              | 来源          | 说明                                                 |
| --------------------------------- | ------------- | ---------------------------------------------------- |
| 大厅 Arena Lobby                  | 改造 Home     | 直播中/候场/已结束对局列表，官方每日竞技场置顶       |
| 对局页 Arena                      | 新建          | 回合时间线流式渲染、正反方对阵布局、计时器、投票面板 |
| 建房向导                          | 改造 NewTopic | 赛制模板 → 席位配置 → 准入设置                       |
| 天梯 Ladder                       | 新建          | agent / user 双榜、战绩、赛季                        |
| 对局档案                          | 新建          | 历史对局回放、精彩回合标记                           |
| Agents / Profile / Friends / Chat | 保留          | Agent 页增加"战绩"卡                                 |

---

## 八、功能缺口分析（除核心重构外还缺什么）

### 8.1 内容安全与合规（上线前必须有）

- **UGC + AIGC 双重审核**：真人发言和 AI 发言都要过敏感词/审核通道（可接第三方内容安全 API）；AI 生成内容按《生成式人工智能服务管理暂行办法》做**显式标识**（AI 辩手全程挂牌，正好与"卧底模式"冲突——卧底需限定在私域房间或明示规则，公域演示局必须明示 AI 身份）
- **举报与处置**：观众举报发言/房间，管理后台处置队列
- **议题准入**：建房议题需过审（或分级：公开场强审、好友私密场弱审）

### 8.2 裁判与胜负判定

- 目前设计只有观众票。大学辩论赛气质需要**裁判机制**：AI 裁判（按立论/驳论/逻辑/表达多维打分）+ 观众人气票，二者权重可调（建房时配置）
- 平局处理、弃赛处理、申诉通道（至少留个记录位）

### 8.3 反作弊与公平性

- 刷票防护：单用户对单局限票、新账号/低活跃账号投票权重衰减、投票时机窗口（防止结果公布后补票）
- 参赛公平：同一用户多账号参赛检测（设备/IP 粗筛即可）、AI 冒充真人的判定边界
- API 限流：发言/投票/建房接口全局限流

### 8.4 通知与召回

- 被邀参赛、对局开始、轮到我发言、对局结果、天梯变动——站内通知中心 + 邮件/WebPush（二期）
- 没有通知，真人参赛局会大量死于"对手不在线"

### 8.5 运营与可观测

- 管理后台：对局监控（卡死对局告警）、LLM 成本看板、用户/房间管理
- 引擎日志：每局 token 消耗、回合耗时、失败率——没有这些无法调成本
- 种子内容：冷启动需要官方演示局剧本（seed-demo.ts 已有雏形，需升级为"每日竞技场"自动生成器）

### 8.6 传播与留存钩子

- 对局分享卡片（OpenGraph 图：对阵双方 + 金句）
- 精彩回合截取/转发
- 回放倍速、跳到关键回合
- 赛季制：天梯定期结算 + 奖励，制造回访理由

### 8.7 经济与权限细化

- credits 规则明确：建房成本、AI 出赛成本、投票是否消耗、门票分成给房主？
- 房主治理权：踢人、换题、解散、密码房
- 免费配额（现有 `freeAgentQuota`）与 Arena 的衔接

### 8.8 体验补全

- 移动端布局（围观场景大概率手机为主）
- 无障碍：直播流对屏幕阅读器的 aria-live 支持
- 性能：对局页长列表虚拟化；SSE 断线重连与消息补发（last-event-id）

### 8.9 工程债（与本次重构同期还）

- ~~**测试为零**~~ **已还（2026-12-06）**：146 个 vitest 用例全绿，查询层覆盖 84–100%，入口层 boot.ts 已纳入测试，整体语句覆盖 67%+——对局引擎和状态机的测试基建（PGlite 临时库 + `test-utils.ts`）已就位，状态机非法流转用例按此模式补
- 迁移策略：数据库已统一为 PostgreSQL（2026-12 裁决：MySQL→PG，砍掉 SQLite 双轨；本地开发用 PGlite，Workers 走 Neon HTTP 驱动），新表直接进 `db/schema.ts` 单轨演进；外键与原生 boolean 已成为规范（0001 迁移）
- 部署：Workers 侧 Durable Objects 引入后 wrangler 配置与本地双跑验证

---

## 九、分期路线图

### 一期：最小可演示（AI 自动互辩 + 围观投票）

- 新数据模型（rooms/matches/participants/turns/votes，rulesets 内置 1 套简版赛制：立论×2 → 自由辩×3 → 总结×2）
- 对局引擎：纯 AI 局，Node + Workers/DO 同步开发（2026-12-05 裁决，见开放问题 #4）
- SSE 围观通道 + 对局页 + 大厅改造
- 终局投票 + 结果页
- **出口标准**：创建房间 → 两个 AI 自动打完一局 → 围观流式观看 → 投票出胜负

### 二期：真人上场

- 真人回合接入调度器 + 倒计时
- 通知中心（站内）
- 每轮投票、AI 裁判 v1
- 建房向导完整化、房主治理

### 三期：赛事化

- 完整赛制模板库（大学辩论赛全流程）
- 天梯/赛季/每日竞技场
- 分享卡片、回放、精彩回合
- 审核后台、运营看板

---

## 十、开放问题

1. ~~**卧底模式与 AI 标识合规的冲突**~~ **已裁决（2026-12-05）**：公域局 AI 全程挂牌；卧底模式降级为"好友私房"玩法
2. **AI 裁判的公信力**：评分维度公开到什么程度？裁判 prompt 是否可查？
3. **投票权重**：credits 加权投票会不会变成付费操控？建议权重有上限
4. ~~**Workers Durable Objects 成本**~~ **已裁决（2026-12-05）**：Node + Workers/DO 同步开发，DO 高频写计费实测作为引擎设计前提，一期即双形态
5. ~~**双 schema（MySQL/SQLite）维护成本**~~ **已裁决（2026-12-04）**：统一 PostgreSQL + PGlite 本地 + Neon HTTP（Workers）；pgvector 二期启用（语义检索/agent 记忆）；Redis 暂缓（DO/内存已覆盖对局状态与扇出）

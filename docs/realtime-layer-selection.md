# 实时层选型（Realtime Layer Selection）

> **版本**: 1.0
> **状态**: ✅ 已裁决（2026-12-19）——选方案 A（SSE 下行 + tRPC 上行）；匿名围观开放（公开内容匿名可看，治理/成员事件仅登录）；SSE 通道基建随 arena 一期建设，space S3 直接复用
> **前置**: `docs/space-model-design.md` §六（S3 聊天室开门决策）；`docs/arena-redesign.md` §六（对局围观 SSE 决策）
> **范围**: 为两个实时消费方定一个统一传输方案——Arena 对局围观流（arena 一期）与 Space 聊天室（space S3）

---

## 一、问题定义

平台有两个需要「服务端 → 客户端推送」的场景，实时性要求不同：

| 场景               | 上行（客户端→服务端）             | 下行（服务端→客户端）                 | 延迟容忍                |
| ------------------ | --------------------------------- | ------------------------------------- | ----------------------- |
| Arena 对局围观     | 投票、发言（低频，回合制约）      | 回合切换、AI 发言流、计时、状态机迁移 | 秒级（AI 生成本就秒级） |
| Space 聊天室（S3） | 发消息（低频文本，辩论平台非 IM） | 新消息、成员进出、治理动作            | 秒级足够                |

两个场景的共同点：**下行是推送主体，上行都是低频结构化写入**。区别只在 Arena 下行频率略高（AI 逐 token/逐句流式）。

需要裁决的传输方案三选一：

- **A. SSE 下行 + tRPC 上行**（混合，arena-redesign §六现有决策的自然延伸）
- **B. WebSocket 全双工**（space-model §六提到的 DO + WebSocket / Node ws gateway 方向）
- **C. 第三方实时服务**（Pusher / Ably / Supabase Realtime 等托管通道）

## 二、平台硬约束（选型的前提，不是偏好）

这些约束来自 `AGENTS.md`「运行时架构要点」，任何方案都必须在此框架内：

1. **双运行时**：Node（`dist/boot.js`，Docker 单容器自托管）与 Cloudflare Workers（CI 自动部署）。每个方案要写两份实时实现或找到一份能同跑的抽象——这是本项目实时层的**最大成本项**，比协议本身重要。
2. **UGC 先审后发**：所有用户可见内容必须过 `assertContentAllowed`（moderation 层），判定落 `moderation_logs`。上行通道若绕开 tRPC（如 WebSocket 消息帧），等于绕开审核、限流、审计三套既有设施，全部要重接一遍。
3. **限流只认 `/api/trpc/*`**：`boot.ts` 的分桶限流按 tRPC 过程计费。WebSocket 消息帧不在限流覆盖内，需要另建一套消息级限流。
4. **鉴权是 JWT Cookie**（`kimi_sid`）：SSE 用 `EventSource`（`credentials: "include"`）天然复用 `authenticateRequest`；WebSocket 握手需要手工从 `upgrade` 请求解析 Cookie 并走同一套会话校验。
5. **neon-http 无交互式事务**：消息落库本来就只能是单语句 INSERT——这对 A/B 两案无差别，但意味着「消息顺序」不能靠事务保证，要靠 `id` 序列 + 客户端排序（两案同样适用，不构成差异）。
6. **Workers 单 isolate 近似**：现有内存限流已是单 isolate 近似，实时扇出若也走 isolate 内 EventEmitter，近似程度与现状一致，不引入新的一致性等级。

## 三、方案对比

### 3.1 方案 A：SSE 下行 + tRPC 上行

客户端 `GET /api/.../stream`（`text/event-stream`）拿单向推送；所有写操作照旧走 tRPC POST。

**双运行时实现成本（关键维度）**：

- Node 侧：Hono 内置 `streamSSE` / `@hono/sse`，在现有 `boot.ts` 路由里加端点即可，无新进程、无新依赖。
- Workers 侧：fetch handler 返回 `ReadableStream` Response 即是 SSE，**不需要 Durable Objects**——扇出用 isolate 内 EventEmitter（与现有内存限流同级的近似）；跨 isolate 的一致性与断线补发靠 `Last-Event-ID` + 数据库查询兜底（EventSource 协议原生支持重连头）。
- 两端共用同一套扇出接口抽象（同 `connection.ts` 打包期重定向的既有模式），或干脆各写各的——因为实现都只有几十行。

**既有设施复用度**：上行全走 tRPC → moderation、限流、审计、鉴权**零新增代码**；下行是纯读通道，只需在查询层做空间准入校验（`assertSpaceAccess`，S1 已有）。

**断线重连**：`Last-Event-ID` 是 SSE 协议内建语义，服务端只要给每条事件发 `id:`（用消息自增 id 即可），重连后从该 id 补发——补发逻辑是「查 id > lastEventId 的消息」一条 SQL。

**弱点**：

- HTTP/1.1 下浏览器对同域并发连接有限制（约 6 个），长连接会占用；HTTP/2 下无此问题（Cloudflare 与主流反代默认 h2，风险低但要写进部署注意事项）。
- Node 自托管若挂在 nginx 类反代后，需要 `X-Accel-Buffering: no` 关缓冲，否则 SSE 被缓冲成「不推送」——一行响应头的事，但属于必须写进 `deploy/README.md` 的坑。
- 上下行分离意味着「我发的消息何时出现在流里」有轻微竞态（POST 返回成功但流里还没到）——客户端乐观渲染本地回显即可，业界 IM 通行做法。

### 3.2 方案 B：WebSocket 全双工

**双运行时实现成本**：

- Workers 侧：WebSocket 服务端必须由 Durable Object 承载（Worker 本体可以做 WS 客户端，做不了多路复用的服务端扇出）。即引入 DO 类 + `wrangler.toml` 的 `durable_objects` bindings + Hibernation API 才能真正控成本（见 3.4）。
- Node 侧：`boot.ts` 目前由 Hono serve 直接起 HTTP；加 WS 要么在 Node http server 上升级握手（脱离 Hono 路由，鉴权/错误处理手工接），要么独立 ws gateway 进程（Docker 镜像从单进程变多进程，compose 与部署文档都要动）。
- 两端是**两套完全不同的实时架构**，没有共享抽象可言——这是与方案 A 最大的差距。

**既有设施复用度**：低。消息帧绕开 tRPC，moderation / 限流 / 审计 / 会话校验全部要在 WS 消息处理路径上重新接一遍；每条入站消息还要自己落库（单语句 INSERT，倒是与 neon-http 约束兼容）。

**独有优势**：低延迟双向（毫秒级）、服务端主动推可携带二进制、协议开销小。对本项目的两个场景，**这些优势都用不上**——辩论平台聊天是秒级容忍的文本消息，Arena 上行是回合制低频操作。

**弱点**：DO 引入是平台级新基础设施（wrangler 配置、本地 miniflare 双跑验证、CI 部署链路都要跟着动）；Hibernation API 的状态重建（`serializeAttachment` / `deserializeAttachment`）是显著的复杂度与 bug 温床；smoke-test 与 vitest 都要新增 WS 客户端测试路径。

### 3.3 方案 C：第三方实时服务（淘汰）

Pusher/Ably 类托管服务可以免掉双运行时实现，但与项目定位根本冲突：

- **自托管是核心卖点**（Docker 一体化 + BYOK），实时消息经过第三方服务器等于用户聊天内容出库，密码空间的存在性/内容也泄露给第三方——安全模型上不可接受。
- 新增外部依赖与计费面，`deploy/README.md` 的「零新增 Secrets」原则被打破。
- 本地开发（PGlite、无外网假设）反而要 mock 第三方。

**直接淘汰，不进入裁决。**

### 3.4 Workers 侧成本事实（来自 Cloudflare 官方定价，2026-12 核对）

| 计费维度     | 方案 A（SSE，普通 Worker）                                              | 方案 B（WS，Durable Object）                                                             |
| ------------ | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 连接建立     | 每个 SSE 连接 = 1 次 Worker 请求（Paid 计划含 1000 万/月）              | upgrade = 1 次 DO 请求；入站消息按 20:1 折算计费请求                                     |
| 连接存续     | Workers Paid 计划 **Duration 不计费、无上限**；SSE 挂着的 Worker 不烧钱 | DO 按 **wall-clock GB-s** 计费；`accept()` 后不用 Hibernation API 则整个连接期间持续计费 |
| 空闲成本控制 | 天然为零（无 DO 常驻）                                                  | 必须上 Hibernation API 才能让空闲连接不计 Duration；代价是状态手工序列化/重建            |
| 实例上限     | 无（每请求独立）                                                        | 单 DO 实例软限 1000 req/s，聊天室扇出够用但热点房间需分片                                |

结论：**方案 A 在 Workers 侧几乎零边际成本；方案 B 的成本要靠 Hibernation 工程投入去换，而换回来的延迟优势本项目用不上。** Arena 引擎的 DO 是另一回事——那是有状态回合循环的执行体（arena-redesign §五），不是连接扇出器，两者不冲突：即便将来上 DO，也只承载引擎，聊天室扇出不必跟着上 DO。

### 3.5 汇总对比

| 维度                     | A. SSE + tRPC                | B. WebSocket + DO           | C. 第三方             |
| ------------------------ | ---------------------------- | --------------------------- | --------------------- |
| 双运行时实现成本         | 低（两端各几十行）           | 高（两套架构 + 新基建）     | 低但出库              |
| moderation/限流/审计复用 | 全复用（走 tRPC）            | 全部重接                    | 重接 + 第三方侧无法接 |
| 鉴权复用                 | Cookie 天然复用              | 握手手工接                  | 手工接 + 凭证外发     |
| 断线补发                 | Last-Event-ID 协议内建       | 手工实现                    | 视服务商              |
| Workers 边际成本         | ≈0（Duration 不计费）        | GB-s 计费，需 Hibernation   | 订阅费                |
| 自托管兼容               | ✓（反代一行头）              | ✓（但 Node 侧多进程/改造）  | ✗                     |
| 延迟                     | 秒级足够，上下行分离有轻竞态 | 毫秒级全双工                | 秒级                  |
| 测试基建改动             | smoke-test 加 curl 即可      | vitest/smoke 都要 WS 客户端 | mock 服务             |

## 四、裁决（2026-12-19 已确认）

**选 A：SSE 下行 + tRPC 上行，Arena 围观与 S3 聊天室共用同一通道模式。**

具体约定（落入各设计文档）：

1. 端点形态：`GET /api/matches/:id/stream`（Arena）与 `GET /api/spaces/:slug/rooms/:id/stream`（聊天室），均过 `authenticateRequest`（公开房间的围观可匿名，治理事件只推给有权限者——订阅过滤在扇出侧做）。
2. 事件协议：每条事件带 `id:`（消息/回合自增 id）支持 `Last-Event-ID` 补发；`event:` 区分类型（`message` / `turn` / `presence` / `state`），payload 为 JSON。
3. 上行一律 tRPC：发消息 = `room.postMessage`（内部过 `assertContentAllowed` + 限流 + 单语句 INSERT），客户端乐观回显，流到达后按 id 去重。
4. 扇出实现：Node 侧内存 EventEmitter；Workers 侧 isolate 内 EventEmitter + DB 补发兜底（与内存限流同级的单 isolate 近似，写进 AGENTS.md 运行时要点）。**不引入 Durable Objects 做扇出**；Arena 引擎的 DO 化按 arena-redesign 既有裁决独立进行。
5. 部署注意：`deploy/README.md` 增加反代 SSE 缓冲关闭说明（`X-Accel-Buffering: no`）；`AGENTS.md` 记录 HTTP/1.1 并发连接限制的边界。

**推翻本裁决的条件**（写明以便未来重开）：聊天室演进为高频 IM（毫秒级延迟、大文件/语音、万级同时在线单房间），或 Arena 需要服务端主动二进制推送——届时再评估 DO + Hibernation WebSocket，且仅 Workers 侧评估。

## 五、不做什么

- **第三方推送服务**：与自托管 + BYOK 定位冲突（3.3），永久排除，不再重议。
- **Durable Objects 用于聊天室/围观扇出**：扇出不需要常驻有状态对象；DO 只留给 Arena 引擎。
- **WebSocket 客户端兼容层**：选了 A 就不维护「同一前端双通道」抽象，前端只依赖 `EventSource`。
- **房间级消息持久化策略分化**：聊天室消息与议题发言同一张表模式（单语句 INSERT + id 序列），不为实时场景单独发明存储。

---

## 附：开放点裁决记录（2026-12-19）

1. **匿名围观**：✅ 开放——公开内容匿名可订阅 SSE；治理/成员事件仅登录用户可见（订阅过滤在扇出侧做，`authenticateRequest` 在 stream 端点为可选鉴权挂法）。
2. **落地时机**：✅ SSE 通道基建随 arena 一期建设（其出口标准已含「围观流式观看」），space S3 聊天室直接复用，不重复建。

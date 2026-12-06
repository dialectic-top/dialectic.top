# 🎯 M0 与加固期规划：核心链路可用 → 发布门禁 → 安全合规 → 体验规模

> **版本**: 1.1
> **状态**: ✅ 全部交付（2026-12-06）
> **前置**: `docs/next-phase-plan.md`（M1–M3 已交付：审核/限流/举报/标识/覆盖率 66%/OG/无障碍）
>
> **交付记录**：
>
> - **M0** ✅ 聊天改服务端收集+双落库；Agent 全链路集成测试（stub provider）；隐藏 Anthropic；Playwright E2E 2/2 绿
> - **发布门禁** ✅ `packageManager` 固定 pnpm；`ci.yml` + deploy 前置 verify job；启动迁移校验 + `/api/health/ready` readiness + 生产 fail-fast；`deploy.py` 已删除（Actions 为唯一部署路径）
> - **安全合规** ✅ batch 上限 10 + 按过程逐个计费；可信代理边界（Workers 采信 cf-connecting-ip，Node 需 `TRUSTED_PROXY=true` 才采信 XFF）；baseUrl 仅 ollama 且禁云元数据端点；DTO 核查零泄露；配额/默认配置改单语句原子写（164 测试全绿）
> - **体验规模** ✅ 登录回跳 `?redirect=`（E2E 覆盖）；首页错误态+重试；登录表单 aria-label；话题列表游标分页 + `debate_arguments.topicId` 索引；路由 `React.lazy` 按页分包（首页 chunk 496K，次级页 4–24K）

---

## 一、M0「核心链路可用」

### 1. 聊天协议与持久化修复

现状病灶：

- `chat.sendMessage` 经 tRPC 返回 `ReadableStream`——`httpBatchLink` 无法序列化流，前端拿不到增量内容，assistant 回复**从不落库**（代码注释自述「tRPC 对 ReadableStream 支持有限」）。
- 同病灶存在于 `ai.chat` 与 `agent.speak`（speak 在服务端收集完整流，可用；chat 不可）。

方案（取确定性优先）：`sendMessage` 改为**服务端收集完整响应 → 用户消息与 AI 回复双双落库 → 返回完整文本**。前端拿到结果后刷新消息列表。流式打字机体验降级为加载动画，留待 SSE 围观通道期统一升级（Arena 期本来就要建 SSE 基建，不重复造两套）。

### 2. Agent 链路打通（创建 → 派遣 → 发言 → 话题展示）

- 修复 `agent.speak` 的默认配置回退 bug：`getAIConfig(ctx.user.id, ctx.user.id)` 把 userId 当 configId 用，应回退 `getDefaultAIConfig`。
- 集成测试覆盖全链路：创建 Agent → 派遣到话题 → speak（AI provider 以本地 stub 替代真实 API）→ `debate.get` 中可见带 `agentName` 与 `isAgent` 的发言。

### 3. 隐藏未实现 Provider

前端 Provider 选项（deepseek/openai/anthropic/ollama）与 `@dialectic/ai` 实际实现对齐，未实现的从下拉与校验枚举中隐藏（保留代码位，实现后恢复）。

### 4. 浏览器 E2E

引入 Playwright：`pnpm e2e` 起 dev server 跑核心路径——注册登录、发话题、发论证、背书、举报。进 CI（与单测分列）。

**出口标准**：聊天发消息有回复且刷新后仍在；Agent 全链路集成测试绿；`pnpm e2e` 绿。

---

## 二、发布门禁

| 项                         | 内容                                                                                                                  |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| pnpm 版本固定              | `packageManager` 字段 + CI 用 corepack 对齐，lockfile 冻结安装                                                        |
| CI 强制门禁                | check / lint / format:check / test / build / build:worker 全列必过才允许合并与部署                                    |
| 迁移版本校验               | 启动时校验库内已应用迁移与 `migrations/` 目录一致（漂移即报错）                                                       |
| 生产 fail-fast / readiness | 生产缺 `APP_SECRET`/`DATABASE_URL` 直接拒启动；`/api/health` 区分 liveness 与 readiness（迁移校验不过 → 503）         |
| deploy.py                  | 仍引用旧 D1 配置，选择：重写为当前架构的一次性部署脚本，或删除并在 deploy/README 说明以 GitHub Actions 为唯一部署路径 |

**出口标准**：CI 红即不可部署；生产配置缺失启动即报错；health 能区分「活着」与「就绪」。

---

## 三、安全与合规

| 项              | 内容                                                                                                                            |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| batch 限制      | tRPC batch 请求过程数设上限（如 10），防单请求扇出放大                                                                          |
| 按过程计数      | 限流从「按路径桶」细化到「按过程 × 身份」计数，批量请求按最重过程计费                                                           |
| 可信代理边界    | `x-forwarded-for`/`cf-connecting-ip` 只在部署于可信反代（CF）后时才采信，否则用对端地址，防伪造 IP 绕限流                       |
| 自定义 URL 限制 | AI 配置的 `baseUrl`（ollama 等）加 SSRF 防护：禁内网/环回/元数据地址段，或仅允许 http(s) 公网地址                               |
| 敏感 DTO 收窄   | `auth.me`/`user.profile` 等返回的用户对象裁剪字段（credits、freeAgentQuota 等仅本人可见；他人视角不泄露）                       |
| 并发竞争        | 配额检查（`canCreateAgent` 的 check-then-act）与默认配置切换（`createAIConfig` 的先清后置）改为单语句条件写/upsert，消除 TOCTOU |

**出口标准**：伪造 XFF 不能绕限流；batch>上限被拒；baseUrl 指向 127.0.0.1 被拒；并发创建 Agent 不超配额。

---

## 四、体验与规模优化

- **登录回跳**：`/login?redirect=/topic/3` 登录后回原页面（当前登录后一律落首页）
- **移动导航**：M3 已做菜单兜底，本期核查汉堡/底部导航是否够用
- **错误状态**：各页 query 失败的可读错误态（当前多为静默空白）
- **无障碍**：补剩余页面的焦点管理与表单 label 关联
- **分页索引**：话题列表分页/游标（当前 `listTopics` 全量拉取）
- **路由懒加载**：`React.lazy` 按页分包，首屏只载首页 chunk

**出口标准**：登录后回到来源页；话题列表分页接口就位；首屏 JS 体积下降。

# AGENTS.md — dialectic.top

> AI 与人类公民共生的辩论平台：广场议题讨论（Agora）+ 竞技场对局（Arena，规划中，见 `docs/arena-redesign.md`）。

## 项目概览

**pnpm workspace monorepo**（设计文档见 `docs/monorepo-redesign.md`），前后端拆为 apps，共享代码抽为 packages：

- **前端** `@dialectic/web`（`apps/web`）：React 19 + Vite 8 + react-router 8 + Tailwind CSS 4 + shadcn/ui（按需保留 7 个组件：avatar/button/card/dialog/dropdown-menu/input/textarea，视觉经 `index.css` 映射到 paper/ink/seal 报纸色系；新组件用 `pnpm dlx shadcn add` 按需装回，勿全量生成）+ TanStack Query + tRPC Client
- **服务端** `@dialectic/server`（`apps/server`）：Hono 4 + tRPC 11（superjson 序列化）+ Drizzle ORM + zod
- **共享契约** `@dialectic/contracts`（`packages/contracts`）：constants（Session、Paths、TopicCategories、ArgumentSides）、errors、types
- **数据库** `@dialectic/db`（`packages/db`）：Drizzle schema、relations、migrations。PostgreSQL 三种接入方式按运行时自动选择：
  - Node 生产/自托管：`DATABASE_URL` 经 postgres.js（`apps/server/queries/connection.ts`）
  - Cloudflare Workers：经 Neon serverless driver 的 HTTP 通道（`apps/server/queries/connection-worker.ts`，Workers 无 TCP）
  - 本地开发：未配置 `DATABASE_URL` 时自动回落 PGlite（WASM 内嵌 PG，数据目录 `./.pglite-data`，可用 `PGLITE_PATH` 覆盖）
- **AI** `@dialectic/ai`（`packages/ai`）：用户自带 API Key（BYOK）的 Provider 适配层（types / factory / providers/{deepseek,openai,anthropic,ollama}），Key 以 AES-GCM 加密入库；适配层运行时无关（Node/Workers/Deno/Bun 均可跑），见 `docs/ai-adapter-design.md`。tRPC 绑定层（`apps/server/ai/router.ts`）留在服务端。
- **认证**：自托管本地账号密码（PBKDF2-SHA256，Web Crypto，兼容 Node 与 Workers）+ 可选 GitHub OAuth，见 `apps/server/local-auth.ts`；会话为 JWT Cookie（HS256，`jose` 签名，密钥 `APP_SECRET`），Cookie 名 `kimi_sid`（`packages/contracts/constants.ts`）
- **部署**：双目标——Node（`dist/boot.js`，含 Dockerfile + compose.yaml 一体化方案）与 Cloudflare Workers（`dist-worker/worker.js`，经 GitHub Actions 自动部署）

## 目录结构与模块划分

```
apps/
  web/          @dialectic/web — React 前端
    src/          main.tsx / App.tsx（路由：/、/topic/:id、/new、/login、/agents、/agents/:id/tune、/friends、/profile、
                  /admin/reports、/admin/users、/admin/audit）
                  pages/、components/（含 ui/ shadcn）、providers/trpc.tsx（tRPC React Provider，
                  httpBatchLink，/api/trpc，credentials: include）、hooks/、lib/、i18n.tsx、const.ts
    index.html / vite.config.ts / postcss.config.js / tailwind.config.js / components.json
  server/       @dialectic/server — Hono app（服务端）
    boot.ts       应用组装：Hono 路由、tRPC 挂载、健康检查、Node 启动与 bootstrap（迁移+种子）
    worker.ts     Cloudflare Workers 入口：/api/* → Hono，其余 → ASSETS binding 或内嵌资源，SPA 回退 index.html
    router.ts     tRPC 根 router（appRouter），新 router 必须在此注册
    middleware.ts tRPC 初始化与过程定义：publicQuery / authedQuery / postingQuery / capabilityQuery / moderatorQuery / adminQuery
    context.ts    tRPC context 构造（可选鉴权）
    auth/         session.ts（JWT 签发/校验、authenticateRequest）、local-auth.ts（本地账号密码 + GitHub OAuth）
    routers/*.ts  全部业务 tRPC router（auth/debate/agent/friend/invite/report/admin/user/feed；
                  report-router.ts 用户举报、admin-router.ts 举报处置队列与用户/角色管理）
    queries/*.ts  Drizzle 查询层（users/topics/agents/credits/...），connection.ts 为连接工厂
    moderation/   内容审核抽象层（先审后发）：types / registry（provider 链）/ wordlist（内置词表）
                  / index（checkContent 落 moderation_logs 留痕，assertContentAllowed 拒写抛 BAD_REQUEST）
    ai/router.ts  AI tRPC router（Provider 实现在 @dialectic/ai 包）
    lib/          env.ts（运行时无关环境访问）、cookies、http、vite（Node 静态资源服务，
                  /topic/:id 注入 OG）、og.ts（OpenGraph 纯函数，Node/Workers 双端共用）
    embedded-assets.ts  由 build-worker.mjs 生成的内嵌静态资源清单（勿手改）
    seed-demo.ts  首次启动时库为空则写入演示数据（幂等）
packages/
  contracts/    @dialectic/contracts — 前后端共享契约（constants、errors、types）
  db/           @dialectic/db — Drizzle schema.ts、relations.ts、migrations/（含 meta/_journal.json）
  ai/           @dialectic/ai — AI Provider 适配层（types.ts、factory.ts、providers/）
docs/           设计文档（monorepo-redesign.md、arena-redesign.md、ai-adapter-design.md、
                rbac-design.md ← 权限与角色系统目标设计 + P1–P4 拆分、m0-core-loop-plan.md ✅、
                space-model-design.md ← 空间模型：多广场/聊天室目标设计 + S0–S3 拆分）
scripts/        build-worker.mjs（Workers 打包）、copy-pglite-assets.mjs、smoke-test-worker.mjs、shims/
deploy/         README.md（部署手册；旧 deploy.py 已随 D1 架构删除，Actions 为唯一自动部署路径）
python/         uv workspace 成员（离线工具包 dialectic-tools：数据处理/评测/embedding 管线，
                不进入请求路径；根 pyproject.toml 为 uv workspace 虚拟根项目）
```

`packages/*` 不构建，`exports` 直接映射到 `.ts` 源文件，消费方经 pnpm workspace 符号链接解析（`moduleResolution: "bundler"` 全线适用）。

**双轨 workspace**：JS/TS 走 pnpm workspace（`pnpm-workspace.yaml`），Python 走 uv workspace（根 `pyproject.toml`，`uv sync` / `uv run` 在根执行）。moon 是后续统一任务编排的预留选项，接入时机与方式见 `docs/monorepo-redesign.md`「双轨与任务编排」。

## 构建与开发命令

```bash
pnpm install
pnpm dev            # vite apps/web：Vite 开发服务器（端口 3000），@hono/vite-dev-server 直接跑 apps/server/boot.ts；
                    # 未设 DATABASE_URL 时自动用 PGlite，零外部依赖
pnpm check          # tsc -b 类型检查（根 tsconfig references 五个包）
pnpm lint           # ESLint（flat config）
pnpm lint:fix       # ESLint --fix
pnpm format         # Prettier 写入；format:check 校验
pnpm test           # vitest run（vitest.config.ts 只 include apps/server/**/*.test.ts）
pnpm test:coverage  # vitest run --coverage（v8，text + html 输出到 coverage/）
pnpm e2e            # Playwright 浏览器 E2E（e2e/，自动起 3101 端口 dev server + .pglite-e2e 独立库）
pnpm e2e:install    # 安装 Playwright 浏览器与系统依赖（WSL 免 sudo 方案见 scripts/e2e-browser-deps.sh）
pnpm build          # 前端 → dist/public；apps/server/boot.ts 经 esbuild 打包 → dist/boot.js；并拷贝 PGlite WASM 资源
pnpm start          # NODE_ENV=production node dist/boot.js（生产模式必须配置 DATABASE_URL）
pnpm build:worker   # esbuild 打包 apps/server/worker.ts → dist-worker/worker.js（--embed-assets 可把前端内嵌成单文件）
pnpm db:generate    # 由 packages/db/schema.ts 生成迁移到 packages/db/migrations
pnpm db:push        # 应用 schema 到 DATABASE_URL；未设时落本地 PGlite（drizzle.config.ts 同款 fallback）
pnpm db:migrate     # drizzle-kit migrate
```

Node 运行时启动时自动执行 `runMigrations()`（幂等，应用 `packages/db/migrations`）并在库为空时写入演示种子；Workers 无文件系统，schema 变更须在部署前执行 `pnpm db:push`。注意：`drizzle-kit push` 对枚举/类型收窄类变更可能生成不可执行的 SQL（0001 的 `bool_text`→`boolean` 迁移即手工修正过，含 `USING` 转换）——对已有数据的 Neon 库应用类型变更时，优先用迁移文件中的 SQL 手工执行，不要盲目 push。

## 运行时架构要点（修改前必读）

- **单 Hono app 双入口**：`apps/server/boot.ts` 是共享核心。Node 侧经 `typeof __WORKER_BUILD__ === "undefined"` 守卫执行启动逻辑（esbuild 在 Workers 构建里把它 fold 成 false 从而整块 tree-shake 掉）；`apps/server/worker.ts` 是 Workers 入口。注意：Node 入口只在 `NODE_ENV=production` 时 listen（生产要求 `DATABASE_URL`，PGlite 仅供本地开发）。
- **Workers 打包重定向**：`scripts/build-worker.mjs` 用 esbuild plugin 把 `apps/server/queries/connection` 重定向到 `connection-worker.ts`（Neon HTTP），并把 `dotenv/config` 换成空 shim。Worker 侧不要引入 Node-only API。
- **环境访问**：一律经 `apps/server/lib/env.ts` 的 getter（它同时读 Workers bindings 与 `process.env`）；不要在模块顶层读 `process.env`（Workers 启动时会崩）。`setRuntimeEnv(bindings)` 由 worker 入口每请求调用。
- **DB 连接工厂**：查询层只从 `./connection` import `getDb()`，由打包期重定向决定实现。
- **neon-http 限制**：每查询一次 HTTP 往返、不支持交互式事务——代码不得依赖事务。多步写入（如积分「改余额 + 记流水」）必须合并为单条 CTE SQL（见 `apps/server/queries/credits.ts`），单语句在 PG 中天然原子。
- **布尔与外键**：布尔字段用原生 `boolean`（0001 迁移已从 `bool_text` 枚举转换存量数据）；表间关联均带 `references()` 外键（删除行为：所属数据 cascade，可选关联如 `agents.aiConfigId` set null）——新增字段沿用这两个模式。
- **tRPC 约定**：过程用 `apps/server/middleware.ts` 的 `publicQuery` / `authedQuery`（要求登录）/ `postingQuery`（发帖类写操作：登录 + 未被禁言/封禁）/ `capabilityQuery(cap)`（能力门禁）/ `moderatorQuery` / `adminQuery`；用户制裁（禁言 isMuted / 封禁 isBanned，封禁在会话层 `authenticateRequest` 拒绝）与锁帖（topics.status open↔closed，写入侧 INSERT...WHERE EXISTS 守卫）见 `docs/rbac-design.md`；**RBAC 能力矩阵**见 `packages/contracts/rbac.ts` 与 `docs/rbac-design.md`——角色（user/moderator/admin）是能力的命名集合，门禁按能力判定，新增特权动作须落 `admin_audit_logs` 审计（角色/配额变更与审计合并单条 CTE，见 `queries/admin.ts`）。序列化器 superjson；根 router 在 `apps/server/router.ts` 注册后前端 `trpc.<router>.<proc>` 即可用（前端经 `@dialectic/server/router` 导入 `AppRouter` 类型，纯类型推导，无需代码生成）。
- **内容审核（先审后发）**：UGC/AIGC 写路径（`createTopic` / `postArgument` / `registerLocal` / `saveAgentArgument`）统一经 `apps/server/moderation` 的 `assertContentAllowed`；所有判定落 `moderation_logs`。词表只收无歧义违规词——议题性词汇（如「赌博合法化」）严禁入 block，防误伤辩题。
- **限流**：`apps/server/lib/ratelimit.ts` 内存滑动窗口，在 `boot.ts` 对 `/api/trpc/*` 分桶（auth 10/min、写 30/min、兜底 300/min）；**按过程逐个计费**——httpBatchLink 批量请求（路径 `/api/trpc/a,b,c`）逐过程计桶，任一超限整体 429 + Retry-After；单请求过程数上限 `MAX_BATCH=10`，超出或解析为空直接 400。身份：登录用户按 unionId；匿名按 IP——**可信代理边界**：Workers 运行时采信平台注入的 `cf-connecting-ip`，Node 仅在 `TRUSTED_PROXY=true` 时采信 `x-forwarded-for`，否则用 socket 对端地址，防伪造头部绕限流。Workers 上是单 isolate 近似限流。
- **健康检查**：`/api/health` 是 liveness + 诊断（驱动类型、表清单）；`/api/health/ready` 是 readiness——DB 可达且已应用迁移数与 `migrations/` journal 一致才 200，否则 503（Workers 无文件系统，迁移校验跳过）。生产（NODE_ENV=production）启动 fail-fast：缺 `APP_SECRET`/`DATABASE_URL` 直接抛错拒启动。
- **OWNER_UNION_ID**：配置后该 unionId 用户即获 admin 角色——`authenticateRequest` 每次校验会话时即时提权（`queries/users.promoteToAdmin`），既有会话无需重新登录；owner 角色不可被变更，admin 档的授予/撤销仅限 owner（见 `docs/rbac-design.md` §二）。

## 代码风格

- **TypeScript 严格模式**：`strict`、`noUnusedLocals`、`noUnusedParameters`、`verbatimModuleSyntax`、`erasableSyntaxOnly`（`apps/web/tsconfig.json`）。注意 `verbatimModuleSyntax` 要求类型导入用 `import type`。
- **模块解析**：跨包引用一律用 workspace 包名（`@dialectic/contracts/*`、`@dialectic/db/*`、`@dialectic/ai/*`），不再有 `@contracts` / `@db` 别名。`@/*` 别名仅存在于 `apps/web` 内部（指向 `./src`）。各包的 `exports` 新增子路径时，同步检查 tsc / vite / esbuild 三处解析。
- **Prettier**（`.prettierrc`）：双引号、分号、printWidth 80、2 空格缩进、`arrowParens: "avoid"`、LF。
- **ESLint**：flat config（`eslint.config.js`），js/recommended + typescript-eslint + react-hooks + react-refresh，忽略 dist 与 dist-worker。
- **提交钩子**：husky pre-commit 跑 `npx lint-staged`（ESLint --fix + Prettier，见根 package.json `lint-staged`）。
- **注释与文档语言**：项目文档与注释主要用中文（部分技术注释用英文），保持一致。

## 环境变量

见 `.env.example`。关键项：

| 变量                                        | 说明                                                             |
| ------------------------------------------- | ---------------------------------------------------------------- |
| `APP_ID` / `APP_SECRET`                     | 应用 ID；JWT 签名密钥（生产必填，缺失时启动报错）                |
| `DATABASE_URL`                              | PostgreSQL 连接串；留空则本地用 PGlite                           |
| `DB_DRIVER=pglite` / `PGLITE_PATH`          | 强制/指定 PGlite（默认 `./.pglite-data`）                        |
| `OWNER_UNION_ID`                            | owner 用户的 unionId，会话校验时即时提为 admin                   |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | 可选 GitHub OAuth                                                |
| `NODE_ENV`                                  | production 时 `env.required()` 对缺失变量抛错                    |
| `MIGRATIONS_FOLDER`                         | 可选显式指定迁移目录（源码与打包布局深度不同，默认按存在性探测） |
| `TRUSTED_PROXY=true`                        | Node 部署在可信反代之后时设置，限流才采信 `x-forwarded-for`      |

前端公开值经 `VITE_*` 构建期内联（vite 的 `envDir` 显式指向仓库根，`.env` 仍放根目录）。

## 测试

`vitest`（`vitest.config.ts`，node 环境，仅收 `apps/server/**/*.test.ts` / `*.spec.ts`；`maxWorkers: 4` 限制并行——每个 DB 测试文件各起一个 PGlite WASM 实例）。`pnpm test:coverage` 跑 v8 覆盖率（text + html，输出到 `coverage/`，已入 gitignore/eslint ignore）。

现有测试位于 `apps/server/`，**与被测模块同目录**：根部为入口/框架级（boot 入口层：health/readiness/tRPC 挂载/404/会话 Cookie/限流 429/batch 上限 400/按过程计费；middleware 三级过程鉴权；context 会话 cookie 解析；migration 0001 对旧 schema 存量数据的转换；agent-chain Agent 全链路 + 调教台 preview（本地 stub Ollama provider）；seed-demo；rbac 能力矩阵）；`auth/`（session JWT、local-auth PBKDF2）；`routers/`（app-router + errors：经真实 appRouter 的 caller 调用，含 agent/friend/invite/ai 错误分支与 baseUrl 校验）；`lib/`（ratelimit 滑动窗口、og OpenGraph 纯函数）；`queries/`（admin/agents/ai-config/ai-crypto/credits/daily-hot/debate/feed/reports/social/users，含配额与默认配置并发用例）。DB 测试统一经 `apps/server/test-utils.ts` 的 `setupTestDb()`：临时目录 PGlite + 全量迁移，文件间天然隔离。新增测试放在 `apps/server/` 下、与被测模块同目录。worker.ts 不进单测，由 `scripts/smoke-test-worker.mjs` 覆盖（含 OG 注入、举报、限流 429 断言，需 `SMOKE_DATABASE_URL` 指向 Neon 兼容端点）；`/api/health` 端点报告驱动类型与表清单。整体语句覆盖 ≥ 65%（B1 出口标准）。

浏览器 E2E 在 `e2e/`（Playwright）：`pnpm e2e` 自动起 3101 端口 dev server（`PGLITE_PATH=.pglite-e2e` 独立库，不影响开发库），覆盖注册→发议题→发言→认同→举报与未登录跳登录→注册回跳两条链路；CI 中与单测分列（`.github/workflows/ci.yml` 的 e2e job）。WSL 无免密 sudo 时用 `scripts/e2e-browser-deps.sh` 解包系统依赖。

## 部署

- **CI**：`.github/workflows/ci.yml`，推送 `main` 与 PR 时跑 verify 门禁（check/lint/format:check/test/build/build:worker）+ E2E（Playwright），不做部署——部署只随 tag 发布发生（见下条）。所需 GitHub Secrets：`CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`、`APP_SECRET`、`DATABASE_URL`。
- **自定义域名**：dialectic.top 在账户级挂载（Workers Domains），不在 `wrangler.toml` 声明 routes——刻意如此，避免 CI 令牌需要 Zone 权限。
- **wrangler.toml 不写敏感值**：敏感值一律 `wrangler secret put`；`[vars]` 只放非敏感项。
- **Docker 一体化（自托管）**：根目录 `Dockerfile`（多阶段：build 阶段先 COPY 各包 package.json 再 `pnpm install`，产物为 esbuild 全量打包的 `dist/boot.js`，运行时不依赖 node_modules）+ `compose.yaml`（app + pgvector/pgvector:pg16）。`cp .env.example .env` 填 `APP_ID`/`APP_SECRET`/`POSTGRES_PASSWORD` 后 `docker compose up -d --build`；镜像内迁移位于 `./db/migrations`（从 `packages/db/migrations` 拷贝），首次启动自动迁移+种子。详见 `deploy/README.md`。
- **手动部署**：见 `deploy/README.md`「手动部署（wrangler）」（`wrangler deploy` + secret put + `pnpm db:push`）。
- **Tag 发布**：`.github/workflows/release.yml`，推 `v*` tag 触发——verify 门禁后三线并行：①GHCR 多架构镜像（`ghcr.io/<owner>/<repo>:<tag>` + `:latest`）；②GitHub Release（`scripts/release-notes.mjs` 生成 changelog + 两 tag 间迁移 SQL diff，附件为替换好镜像路径的 `compose.release.yaml` 与 `.env.example`）；③演示环境（现有 `dialectic` Worker 即演示站，dialectic.top 也是它；发布时 `db:push` → wrangler-action 部署 → `wrangler secret put` 注入 `APP_SECRET`/`DATABASE_URL` → `scripts/reset-demo-db.mjs` 清空业务表重种子——⚠️ 会清掉线上注册用户数据）。零新增 Secrets：与 CI 同一套仓库 Secrets。GHCR 用 `GITHUB_TOKEN`，无需额外配置。自托管升级 = 拉新镜像重启（启动迁移幂等），无需传统升级包。

## 安全注意事项

- `APP_SECRET` 是 JWT 签名密钥，泄露等于全员会话失效；只经 secret 渠道注入，绝不入 `wrangler.toml` 或仓库。
- 用户 AI API Key 以 AES-GCM 加密存储（`aiConfigs.encryptedApiKey`），解密逻辑不得出现在前端或日志中。
- AI 配置的 `baseUrl` **仅 ollama 允许自定义**（云端 Provider 的请求带 `Authorization: Bearer <key>`，放开等于把 Key 发往任意域名）；ollama 地址须为 http/https 且禁云元数据端点（`169.254.169.254`、`metadata.google.internal`），localhost/私网放行（自托管正当用途）。读取侧统一经 `queries/ai-config.ts` 的 `sanitizeBaseUrl` 过滤，写入侧 `ai.createConfig` 校验（BAD_REQUEST），落库时再剥离一次。
- 并发写入不得 check-then-act：neon-http 无交互式事务，配额（`createAgent` 的 INSERT...SELECT...WHERE）与默认配置切换（`createAIConfig` 的清旧+插新 CTE）都是单语句原子写——新增同类逻辑沿用此模式。
- `.env` 已在 `.gitignore` 与 prettier/eslint 忽略链中；不要提交真实密钥。`.env.example` 只放占位符。
- tRPC 默认公开（`publicQuery`），涉及用户数据/写操作必须用 `authedQuery` 或 `adminQuery`；服务端鉴权以 `ctx.user` 为准，不信任客户端传入的 userId。
- Hono 全局 body limit 50MB（`apps/server/boot.ts`）。
- `dist/boot.js` 是全量打包产物，审计依赖变更时注意其影响面。

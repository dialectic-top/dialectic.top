# AGENTS.md — dialectic.top

> AI 与人类公民共生的辩论平台：广场议题讨论（Agora）+ 竞技场对局（Arena，规划中，见 `docs/arena-redesign.md`）。

## 项目概览

单仓库全栈应用（pnpm 管理，非 workspace 多包），前后端同仓、共享类型：

- **前端**：React 19 + Vite 8 + react-router 8 + Tailwind CSS 4 + shadcn/ui（Radix 全家桶）+ TanStack Query + tRPC Client
- **后端**：Hono 4 + tRPC 11（superjson 序列化）+ Drizzle ORM + zod
- **数据库**：PostgreSQL。三种接入方式按运行时自动选择：
  - Node 生产/自托管：`DATABASE_URL` 经 postgres.js（`api/queries/connection.ts`）
  - Cloudflare Workers：经 Neon serverless driver 的 HTTP 通道（`api/queries/connection-worker.ts`，Workers 无 TCP）
  - 本地开发：未配置 `DATABASE_URL` 时自动回落 PGlite（WASM 内嵌 PG，数据目录 `./.pglite-data`，可用 `PGLITE_PATH` 覆盖）
- **AI**：用户自带 API Key（BYOK），适配层在 `api/ai/`，支持 DeepSeek / OpenAI / Anthropic / Ollama，Key 以 AES-GCM 加密入库；适配层要求运行时无关（Node/Workers/Deno/Bun 均可跑），见 `docs/ai-adapter-design.md`
- **认证**：自托管本地账号密码（PBKDF2-SHA256，Web Crypto，兼容 Node 与 Workers）+ 可选 GitHub OAuth，见 `api/local-auth.ts`；会话为 JWT Cookie（HS256，`jose` 签名，密钥 `APP_SECRET`），Cookie 名 `kimi_sid`（`contracts/constants.ts`）
- **部署**：双目标——Node（`dist/boot.js`，含 Dockerfile + compose.yaml 一体化方案）与 Cloudflare Workers（`dist-worker/worker.js`，经 GitHub Actions 自动部署）

## 目录结构与模块划分

```
api/            服务端（Hono app）
  boot.ts       应用组装：Hono 路由、tRPC 挂载、健康检查、Node 启动与 bootstrap（迁移+种子）
  worker.ts     Cloudflare Workers 入口：/api/* → Hono，其余 → ASSETS binding 或内嵌资源，SPA 回退 index.html
  router.ts     tRPC 根 router（appRouter），新 router 必须在此注册
  middleware.ts tRPC 初始化与过程定义：publicQuery / authedQuery / adminQuery
  context.ts    tRPC context 构造（可选鉴权）
  auth.ts       JWT 签发/校验、authenticateRequest
  local-auth.ts 本地账号密码 + GitHub OAuth
  auth-router.ts / debate-router.ts / routers/*.ts   各业务 tRPC router
  queries/*.ts  Drizzle 查询层（users/topics/agents/credits/...），connection.ts 为连接工厂
  ai/           AI Provider 适配层（types / factory / providers/{deepseek,openai,anthropic,ollama} / router）
  lib/          env.ts（运行时无关环境访问）、cookies、http、vite（静态资源服务）
  embedded-assets.ts  由 build-worker.mjs 生成的内嵌静态资源清单（勿手改）
  seed-demo.ts  首次启动时库为空则写入演示数据（幂等）
contracts/      前后端共享契约：constants（Session、Paths、TopicCategories、ArgumentSides）、errors、types
db/
  schema.ts     Drizzle schema（users/aiConfigs/agents/topics/debateArguments/...）
  relations.ts  表关系
  migrations/   drizzle-kit 生成的迁移（含 meta/_journal.json）
src/            前端
  main.tsx / App.tsx   入口与路由（/、/topic/:id、/new、/login、/agents、/chat、/friends、/profile）
  pages/      页面组件
  components/ 共享组件 + components/ui（shadcn）
  providers/trpc.tsx   tRPC React Provider（httpBatchLink，/api/trpc，credentials: include）
  hooks/、lib/、i18n.tsx、const.ts
docs/           设计文档（arena-redesign.md 为当前路线，ai-adapter-design.md 为 AI 层架构）
scripts/        build-worker.mjs（Workers 打包）、copy-pglite-assets.mjs、smoke-test-worker.mjs、shims/
deploy/         deploy.py（一次性 Cloudflare API 部署脚本，stdlib only）+ README.md（部署手册）
```

## 构建与开发命令

```bash
pnpm install
pnpm dev            # Vite 开发服务器（端口 3000），@hono/vite-dev-server 直接跑 api/boot.ts；
                    # 未设 DATABASE_URL 时自动用 PGlite，零外部依赖
pnpm check          # tsc -b 类型检查（tsconfig 三个 project：app/node/server）
pnpm lint           # ESLint（flat config）
pnpm lint:fix       # ESLint --fix
pnpm format         # Prettier 写入；format:check 校验
pnpm test           # vitest run（vitest.config.ts 只 include api/**/*.test.ts；目前仓库无测试文件）
pnpm build          # 前端 → dist/public；api/boot.ts 经 esbuild 打包 → dist/boot.js；并拷贝 PGlite WASM 资源
pnpm start          # NODE_ENV=production node dist/boot.js
pnpm build:worker   # esbuild 打包 api/worker.ts → dist-worker/worker.js（--embed-assets 可把前端内嵌成单文件）
pnpm db:generate    # 由 db/schema.ts 生成迁移到 db/migrations
pnpm db:push        # 应用 schema 到 DATABASE_URL；未设时落本地 PGlite（drizzle.config.ts 同款 fallback）
pnpm db:migrate     # drizzle-kit migrate
```

Node 运行时启动时自动执行 `runMigrations()`（幂等，应用 `db/migrations`）并在库为空时写入演示种子；Workers 无文件系统，schema 变更须在部署前执行 `pnpm db:push`。

## 运行时架构要点（修改前必读）

- **单 Hono app 双入口**：`api/boot.ts` 是共享核心。Node 侧经 `typeof __WORKER_BUILD__ === "undefined"` 守卫执行启动逻辑（esbuild 在 Workers 构建里把它 fold 成 false 从而整块 tree-shake 掉）；`api/worker.ts` 是 Workers 入口。
- **Workers 打包重定向**：`scripts/build-worker.mjs` 用 esbuild plugin 把 `api/queries/connection` 重定向到 `connection-worker.ts`（Neon HTTP），并把 `dotenv/config` 换成空 shim。Worker 侧不要引入 Node-only API。
- **环境访问**：一律经 `api/lib/env.ts` 的 getter（它同时读 Workers bindings 与 `process.env`）；不要在模块顶层读 `process.env`（Workers 启动时会崩）。`setRuntimeEnv(bindings)` 由 worker 入口每请求调用。
- **DB 连接工厂**：查询层只从 `./queries/connection` import `getDb()`，由打包期重定向决定实现。
- **neon-http 限制**：每查询一次 HTTP 往返、不支持交互式事务——代码不得依赖事务。
- **布尔存文本**：schema 中布尔字段用 `bool_text` 枚举（"true"/"false" 文本存储），保持 API 契约不变，前端与 contracts 依赖该形态——新增布尔字段沿用此模式。
- **tRPC 约定**：过程用 `api/middleware.ts` 的 `publicQuery` / `authedQuery`（要求登录）/ `adminQuery`（要求 role=admin）；序列化器 superjson；根 router 在 `api/router.ts` 注册后前端 `trpc.<router>.<proc>` 即可用（类型经 `AppRouter` 类型推导，无需代码生成）。
- **OWNER_UNION_ID**：配置后首个登录用户获得 admin 角色。

## 代码风格

- **TypeScript 严格模式**：`strict`、`noUnusedLocals`、`noUnusedParameters`、`verbatimModuleSyntax`、`erasableSyntaxOnly`（`tsconfig.app.json`）。注意 `verbatimModuleSyntax` 要求类型导入用 `import type`。
- **路径别名**：`@/* → src/*`、`@contracts/* → contracts/*`、`@db/* 与 db/* → db/*`（vite/tsconfig/esbuild/vitest 四处均有配置，新增别名要同步）。
- **Prettier**（`.prettierrc`）：双引号、分号、printWidth 80、2 空格缩进、`arrowParens: "avoid"`、LF。
- **ESLint**：flat config（`eslint.config.js`），js/recommended + typescript-eslint + react-hooks + react-refresh，忽略 dist 与 dist-worker。
- **提交钩子**：husky pre-commit 跑 `npx lint-staged`（ESLint --fix + Prettier，见 package.json `lint-staged`）。
- **注释与文档语言**：项目文档与注释主要用中文（部分技术注释用英文），保持一致。

## 环境变量

见 `.env.example`。关键项：

| 变量                                        | 说明                                                             |
| ------------------------------------------- | ---------------------------------------------------------------- |
| `APP_ID` / `APP_SECRET`                     | 应用 ID；JWT 签名密钥（生产必填，缺失时启动报错）                |
| `DATABASE_URL`                              | PostgreSQL 连接串；留空则本地用 PGlite                           |
| `DB_DRIVER=pglite` / `PGLITE_PATH`          | 强制/指定 PGlite（默认 `./.pglite-data`）                        |
| `OWNER_UNION_ID`                            | 首个登录获 admin 的用户 unionId                                  |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | 可选 GitHub OAuth                                                |
| `NODE_ENV`                                  | production 时 `env.required()` 对缺失变量抛错                    |
| `MIGRATIONS_FOLDER`                         | 可选显式指定迁移目录（源码与打包布局深度不同，默认按存在性探测） |

前端公开值经 `VITE_*` 构建期内联。

## 测试

`vitest` 已配置（`vitest.config.ts`，node 环境，仅收 `api/**/*.test.ts` / `*.spec.ts`），但**仓库当前没有任何测试文件**——`pnpm test` 会报无测试。新增测试应放在 `api/` 下。冒烟验证另有 `scripts/smoke-test-worker.mjs` 和 `/api/health` 端点（报告驱动类型与表清单）。

## 部署

- **Cloudflare Workers（主目标）**：`.github/workflows/deploy.yml`，推送 `main` 即构建（`pnpm build && pnpm build:worker`）并用 wrangler-action（wrangler 4.124.0，必须 4.x）部署；随后以 `wrangler secret put` 注入 `APP_SECRET`、`DATABASE_URL`；最后用 `workers.dev` 域名打 `/api/health` 冒烟（自定义域名 dialectic.top 开了 Bot Fight Mode，CI 网络被 403 拦截属预期）。所需 GitHub Secrets：`CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`、`APP_SECRET`、`DATABASE_URL`。
- **自定义域名**：dialectic.top 在账户级挂载（Workers Domains），不在 `wrangler.toml` 声明 routes——刻意如此，避免 CI 令牌需要 Zone 权限。
- **wrangler.toml 不写敏感值**：敏感值一律 `wrangler secret put`；`[vars]` 只放非敏感项。
- **Docker 一体化（自托管）**：根目录 `Dockerfile`（多阶段，产物为 esbuild 全量打包的 `dist/boot.js`，运行时不依赖 node_modules）+ `compose.yaml`（app + pgvector/pgvector:pg16）。`cp .env.example .env` 填 `APP_ID`/`APP_SECRET`/`POSTGRES_PASSWORD` 后 `docker compose up -d --build`；首次启动自动迁移+种子。详见 `deploy/README.md`。
- **一次性 API 部署**：`deploy/deploy.py`（stdlib only，读 `.env` 中的 APP_SECRET，经 Cloudflare 公开 API 上传 Worker + 资源 + 绑域名）。

## 安全注意事项

- `APP_SECRET` 是 JWT 签名密钥，泄露等于全员会话失效；只经 secret 渠道注入，绝不入 `wrangler.toml` 或仓库。
- 用户 AI API Key 以 AES-GCM 加密存储（`aiConfigs.encryptedApiKey`），解密逻辑不得出现在前端或日志中。
- `.env` 已在 `.gitignore` 与 prettier/eslint 忽略链中；不要提交真实密钥。`.env.example` 只放占位符。
- tRPC 默认公开（`publicQuery`），涉及用户数据/写操作必须用 `authedQuery` 或 `adminQuery`；服务端鉴权以 `ctx.user` 为准，不信任客户端传入的 userId。
- Hono 全局 body limit 50MB（`api/boot.ts`）。
- `dist/boot.js` 是全量打包产物，审计依赖变更时注意其影响面。

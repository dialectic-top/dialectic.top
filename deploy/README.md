# 部署到 Cloudflare（Workers + D1）

> **当前状态：已上线 ✅ https://dialectic.top**
>
> - Worker：`dialectic`（Hono + tRPC 后端 + 静态资源托管）
> - 数据库：D1 `dialectic-db`（id `57a5a7be-8e28-40b8-a6b7-e1320775f602`，APAC），已含演示数据
> - 域名：`dialectic.top`（Workers 自定义域名，zone 已激活）
> - 验证：`/` 200、`/api/health` 正常、`/api/trpc/*` 数据正确、SPA 回退正常

## 方式零：GitHub Actions 自动部署（推荐）

仓库已包含 `.github/workflows/deploy.yml`：推送到 `main` 即自动构建并部署到
Cloudflare。首次使用前，在仓库 **Settings → Secrets and variables → Actions**
添加三个密钥：

| Secret | 值 |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | 专用 CI 令牌（Workers Scripts: Edit + D1: Edit） |
| `CLOUDFLARE_ACCOUNT_ID` | `7a2172e4dbc21bd9dc290c94e85a081c` |
| `APP_SECRET` | `.env` 中的 APP_SECRET 值 |

## 方式一：Python 脚本（无需 Node 依赖）

```bash
npm run build && npm run build:worker
CLOUDFLARE_API_TOKEN=<令牌> python3 deploy/deploy.py
```

方式二：wrangler（`wrangler.toml` 已配置好账户、D1、域名与变量）：

```bash
npm install
npm run build && npm run build:worker
npx wrangler d1 execute dialectic-db --remote --file=deploy/d1-init.sql  # 仅空库时需要
npx wrangler secret put APP_SECRET   # 输入 .env 里的值
npx wrangler deploy
```

Token 所需权限：Account 级 Workers Scripts: Edit、D1: Edit；Zone 级（dialectic.top）
Zone: Read、DNS: Edit。日常 redeploy 建议用定期轮换的受限 Token，不要提交到仓库。

## 架构

```
dialectic.top
├── /api/*  → Worker（Hono）
│   ├── /api/trpc/*        tRPC 路由（debate / auth）
│   ├── /api/oauth/callback  Kimi OAuth 回调
│   └── /api/health        数据库健康检查
└── 其余    → Workers 静态资源（dist/public），未命中回退 index.html（SPA）

数据层：Cloudflare D1（SQLite 方言，Drizzle ORM 驱动）
```

## 代码改动摘要

| 文件 | 说明 |
| --- | --- |
| `api/worker.ts` | Workers 入口：/api/* 走 Hono 应用，其余走静态资源 + SPA 回退 |
| `api/queries/connection-d1.ts` | D1 驱动连接（仅 Worker 打包时替换 `./connection`） |
| `api/lib/env.ts` | 环境变量改为 getter 读取，支持 Workers 运行时绑定注入 |
| `api/queries/active.ts` | 方言选择支持构建期常量（绑定按请求注入，模块初始化时不可得） |
| `api/kimi/auth.ts` | JWKS 懒加载，避免模块加载期读取环境变量 |
| `api/boot.ts` | Node 服务代码块加编译期开关；健康检查兼容异步 D1 驱动 |
| `scripts/build-worker.mjs` | Worker 打包脚本（esbuild） |
| `scripts/generate-d1-seed.py` | 生成 `deploy/d1-init.sql`（结构 + 演示数据） |
| `scripts/smoke-test-worker.mjs` | 本地冒烟测试（better-sqlite3 模拟 D1） |
| `deploy/deploy.py` | 一键部署脚本（纯标准库） |

原 Node 构建与运行方式（`npm run build` / `npm start`）不受影响。

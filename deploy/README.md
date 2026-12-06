# 部署到 Cloudflare（Workers + PostgreSQL）

> 架构：Worker（Hono + tRPC + 静态资源托管），数据库为 PostgreSQL，
> 经 Neon serverless driver（HTTP 通道）访问——Workers 无 TCP，任何兼容
> neon-http 协议的 PG 端点均可（Neon / 自建 neon-proxy）。

## Docker Compose 一体化部署（含数据库）

仓库根目录提供 `Dockerfile` + `compose.yaml`（app + pgvector/pgvector:pg16），
适合测试服务器/自托管一把梭：

```bash
cp .env.example .env   # 至少填 APP_ID / APP_SECRET / POSTGRES_PASSWORD
docker compose up -d --build
# 首次启动自动跑迁移 + 演示种子；访问 http://<host>:3000
```

已在测试服务器 192.168.3.11 验证（Arch Linux，用户级 compose 插件）。
若宿主机 dockerd 桥接网络异常（Arch 滚动升级后未重启 daemon 的已知问题），
可用 host 网络 override 规避——参考测试服务器上的 `compose.override.yaml`
（该文件仅存在于服务器，PG 端口避开被占用的 5432 改用 5433）。

## GitHub Actions 自动部署（推荐）

`.github/workflows/deploy.yml`：推送 `main` 即构建并部署。仓库
**Settings → Secrets and variables → Actions** 需配置：

| Secret                  | 值                                                |
| ----------------------- | ------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`  | 专用 CI 令牌（Account 级 Workers Scripts: Edit）  |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare 账户 ID                                |
| `APP_SECRET`            | JWT 签名密钥                                      |
| `DATABASE_URL`          | PostgreSQL 连接串（postgres://user:pass@host/db） |

## 手动部署（wrangler）

```bash
pnpm install
pnpm build && pnpm build:worker
npx wrangler secret put APP_SECRET     # 粘贴密钥
npx wrangler secret put DATABASE_URL   # 粘贴 PG 连接串
pnpm db:push                           # 应用 schema（首次或 schema 变更后）
npx wrangler deploy
```

Token 权限：Account 级 Workers Scripts: Edit；自定义域名在账户级持久挂载，
无需 Zone 权限。定期轮换受限 Token，不要提交到仓库。

## 架构

```
dialectic.top
├── /api/*  → Worker（Hono）
│   ├── /api/trpc/*            tRPC 路由
│   ├── /api/oauth/github/*    GitHub OAuth（可选）
│   └── /api/health            数据库健康检查
└── 其余    → Workers 静态资源（dist/public），未命中回退 index.html（SPA）

数据层：PostgreSQL（Neon HTTP 驱动，Drizzle ORM）
```

## 自部署登录：账号密码 + GitHub OAuth

1. **账号密码**（默认可用，零配置）：PBKDF2-SHA256（10 万次迭代）加盐哈希存
   `users.passwordHash`，会话为 JWT Cookie。本地账号 `unionId` 为 `local:<用户名>`。
2. **GitHub OAuth**（可选）：在 https://github.com/settings/developers 创建
   OAuth App，回调填 `https://dialectic.top/api/oauth/github/callback`，然后：

   ```bash
   npx wrangler secret put GITHUB_CLIENT_SECRET
   # wrangler.toml [vars] 加 GITHUB_CLIENT_ID 后重新部署
   ```

   未配置时登录页自动隐藏 GitHub 按钮。

## 备注

- ~~`deploy/deploy.py`~~ **已删除（2026-12-06）**：其 D1 建库/初始化与
  `DATABASE_URL=d1://local` 绑定属 SQLite 时代的配置，与现行
  PostgreSQL + Neon HTTP 架构不符。**GitHub Actions 是唯一自动部署路径**
  （见上），一次性手动部署用「手动部署（wrangler）」一节。
- Node 自部署（`pnpm start`）：`.env` 填 `DATABASE_URL=postgres://...` 即可，
  首次启动自动执行迁移；留空则落 PGlite（仅适合本地体验）。

# Monorepo 架构设计

> 目标：将当前单包全栈应用拆分为 pnpm workspace 多包结构，明确包边界，同时保持现有双部署目标（Node / Cloudflare Workers）与构建产物路径不变。

## 现状

单 package.json 管理全部依赖，目录按职责划分（`src/` 前端、`api/` 服务端、`contracts/`、`db/`），跨目录引用依赖路径别名（`@/*`、`@contracts/*`、`@db/*`），别名在 vite / tsconfig / esbuild / vitest 四处重复维护。边界只靠自觉：前端理论上可以 import 服务端代码。

## 目标布局

```
apps/
  web/          @dialectic/web      React 前端（src/、index.html、vite.config.ts、postcss 配置）
  server/       @dialectic/server   Hono/tRPC 服务端（boot.ts、worker.ts、routers、queries、ai/router.ts）
packages/
  contracts/    @dialectic/contracts 前后端共享契约（constants、errors、types）——纯类型与常量，无依赖
  db/           @dialectic/db       Drizzle schema、relations、migrations
  ai/           @dialectic/ai       AI Provider 适配层（types、factory、providers），运行时无关，
                                    符合 docs/ai-adapter-design.md 定位；tRPC 绑定层（ai/router.ts）留在 server
```

## 关键设计决策

### 1. 内部包不构建，直接发布 TS 源码

`packages/*` 不设构建步骤，`package.json` 的 `exports` 直接映射到 `.ts` 源文件：

```jsonc
// packages/contracts/package.json
{
  "name": "@dialectic/contracts",
  "type": "module",
  "exports": {
    "./constants": "./constants.ts",
    "./errors": "./errors.ts",
    "./types": "./types.ts",
  },
}
```

消费方（vite / esbuild / tsc，均 `moduleResolution: "bundler"`）经 pnpm workspace 符号链接解析并编译源码。这与现状（别名直消费源码）行为一致，无额外产物要维护。

### 2. 别名全部退役，改用 workspace 依赖

- `@contracts/*` → `@dialectic/contracts/*`
- `@db/*` → `@dialectic/db/*`
- `@/*` 保留，但只在 `apps/web` 内部有效（指向 `./src`）
- 前端引用服务端 `AppRouter` 类型：`import type { AppRouter } from "@dialectic/server/router"`（server 包导出 `./router` 子路径，web 声明 `workspace:*` 依赖；`import type` 在 `verbatimModuleSyntax` 下被擦除，不会把服务端代码打进前端包）

vite / esbuild / vitest / tsconfig 四处别名配置全部删除，依赖解析统一走 node_modules。

### 3. 构建产物路径不变

根目录脚本保持原有命令名与产物位置，CI（`.github/workflows/ci.yml` / `release.yml`）、`wrangler.toml`、`deploy/deploy.py`、`Dockerfile` 的运行时部分零改动：

| 产物               | 位置（不变）            | 来源                                                    |
| ------------------ | ----------------------- | ------------------------------------------------------- |
| 前端静态资源       | `dist/public`           | `vite build`（root 指向 apps/web）                      |
| Node 服务端 bundle | `dist/boot.js`          | esbuild 打包 `apps/server/boot.ts`                      |
| Worker bundle      | `dist-worker/worker.js` | `scripts/build-worker.mjs` 打包 `apps/server/worker.ts` |

### 4. 脚本一律从仓库根目录执行

根 package.json 的 dev/build 脚本直接在根 cwd 调用二进制（`vite apps/web` 定位 web 根），而不是 `pnpm --filter` 切换 cwd。原因：两处 cwd 敏感行为必须保持以根目录为基准——

- `dotenv/config` 从 cwd 加载 `.env`（根目录）；
- PGlite 默认数据目录 `./.pglite-data`（cwd 相对）。

### 5. Workers 打包重定向改为包内路径

`scripts/build-worker.mjs` 的 esbuild plugin 原先把 `api/queries/connection` 重定向到 `connection-worker.ts`。迁移后路径基准从 `api/` 变为 `apps/server/`，plugin 逻辑不变（filter + resolveDir 判断），仅更新绝对路径；esbuild `alias` 段整体删除。

### 6. drizzle.config.ts 留在根目录

drizzle-kit 的 `schema` / `out` 按 cwd 相对解析，配置改为 `./packages/db/schema.ts` / `./packages/db/migrations`，`db:generate` / `db:push` / `db:migrate` 命令与 cwd（根）不变，`.env` 加载不受影响。

### 7. 迁移目录探测路径更新

`apps/server/queries/connection.ts` 的 `resolveMigrationsFolder()` 候选列表更新：

- 源码布局：`apps/server/queries` → `../../../packages/db/migrations`
- 打包布局（`dist/boot.js`）：`../db/migrations`（Dockerfile 从 `packages/db/migrations` 拷贝到镜像 `./db/migrations`）
- `MIGRATIONS_FOLDER` 环境变量覆盖保持不变

### 8. TypeScript 配置

- 根 `tsconfig.json` 改为纯 solution 文件：references 指向 5 个包，删除 `baseUrl` / `paths`
- 每个包自带 `tsconfig.json`，沿用现有严格选项（strict、verbatimModuleSyntax、erasableSyntaxOnly 等），`tsc -b` 行为不变
- 根 `tsconfig.app.json` / `tsconfig.node.json` / `tsconfig.server.json` 删除

### 9. 依赖归属

| 包                     | 依赖                                                                                                                                                                    |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@dialectic/web`       | React 全家桶、Radix、tRPC client、@trpc/react-query、TanStack Query 等前端运行时依赖 + `@dialectic/contracts` + `@dialectic/server`（类型）                             |
| `@dialectic/server`    | hono、@trpc/server、drizzle-orm、postgres、@neondatabase/serverless、@electric-sql/pglite、jose、cookie、superjson、zod、@aws-sdk/*、dotenv、nanoid + 三个 workspace 包 |
| `@dialectic/db`        | drizzle-orm                                                                                                                                                             |
| `@dialectic/ai`        | 无（fetch/Web API 实现）                                                                                                                                                |
| `@dialectic/contracts` | 无                                                                                                                                                                      |
| 根（工具链）           | typescript、eslint、prettier、vitest、drizzle-kit、esbuild、vite 及 vite 插件、tailwind、husky、lint-staged                                                             |

vite 与插件放根 devDependencies：vite.config.ts 虽在 `apps/web/`，但其 import 由 esbuild 从 apps/web/node_modules 解析，因此 vite 插件（plugin-react、@hono/vite-dev-server、kimi-plugin-inspect-react、tailwind 相关）归 `@dialectic/web`。根只保留 vite 二进制用于根脚本。

### 10. 不受影响的部分

- eslint flat config（`**/*.{ts,tsx}` 通配）、prettier、husky、lint-staged：根级工具，零改动
- `.github/workflows/`（ci.yml / release.yml）：根脚本名不变，零改动
- `wrangler.toml`、`deploy/deploy.py`：产物路径不变，零改动
- 运行时架构要点（双入口、env getter、bool_text、neon-http 限制等）：全部保留

## 迁移步骤

1. 目录搬迁（git mv 保留历史）：`src` → `apps/web/src`，`api` → `apps/server`，`contracts` → `packages/contracts`，`db` → `packages/db`，`api/ai/{types,factory,providers}` → `packages/ai`，`index.html` / `vite.config.ts` → `apps/web`
2. 为 5 个包写 `package.json`（exports、依赖归属）与 `tsconfig.json`
3. 全仓替换 import 别名（`@contracts/`、`@db/` → 包名；`api/ai` 内部相对路径调整；`../../api/router` → `@dialectic/server/router`）
4. 更新 `pnpm-workspace.yaml`、根 `package.json`、`tsconfig.json`、`vite.config.ts`、`vitest.config.ts`、`drizzle.config.ts`、`scripts/build-worker.mjs`、`scripts/copy-pglite-assets.mjs`、`Dockerfile`、`.gitignore`（如需要）
5. `pnpm install` 后全量验证：`pnpm check`、`pnpm lint`、`pnpm format:check`、`pnpm build`、`pnpm build:worker`、`pnpm dev` 冒烟（curl /api/health）、Docker 构建
6. 更新 `AGENTS.md`

## 回滚

整个迁移为目录搬迁 + 配置改动，无源码逻辑变更；git 单次提交前的任何阶段均可 `git checkout` 回滚。

## 双轨与任务编排（后续补充）

### pnpm + uv 双轨

仓库同时存在两个 workspace，按语言分轨：

- **pnpm workspace**（`pnpm-workspace.yaml`）：JS/TS 包，`apps/*` + `packages/*`，是运行时的全部代码
- **uv workspace**（根 `pyproject.toml`）：Python 包，`python/*`。定位为**离线工具**（数据处理、LLM 评测、embedding 管线，如 Arena 二期语义检索的批量编码任务），只产出数据写回 PostgreSQL，不进入请求路径——在线 API 永远由 `apps/server`（TypeScript）提供

根 `pyproject.toml` 是 uv workspace 的虚拟根项目（无 build-system，不安装自身），`uv sync` 在根创建单一 `.venv` 聚合所有成员依赖，`uv.lock` 提交入库。新增 Python 成员：在 `python/` 下建包，根 `[tool.uv.sources]` 加一行 `{ workspace = true }`。

### moon：统一任务编排的预留选项

双轨各自的原生命令（`pnpm *` / `uv run`、`uv sync`）目前够用。**当跨语言任务需要统一编排时**（例如一条命令串起 build → embed → 评测），引入 moon（moonrepo）：

- moon 原生支持 JS（识别 pnpm workspace）与任意语言的任务图（`tasks/*.yml` 声明 Python 任务）
- 接入点预估：`.moon/workspace.yml` + `.moon/toolchains.yml`；`apps/web`、`apps/server` 映射为 moon projects，build/dev 任务接管现有根脚本；`python/*` 以 task 形式挂入依赖图
- 未引入前不要手工维护任何 moon 配置文件，避免未使用的配置腐烂

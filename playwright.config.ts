import { defineConfig } from "@playwright/test";

/**
 * 浏览器 E2E：起独立 dev server（专用 PGlite 数据目录 .pglite-e2e，
 * 不污染开发库），串行执行。匿名 auth 请求共用一个 IP 限流桶（10 次/分钟），
 * 整套件的注册/登录会挤爆它，故 webServer 注入 RATE_LIMIT_DISABLED=true。
 */
// RBAC E2E 依赖站长账号：webServer 注入 OWNER_UNION_ID，该用户注册即 admin。
// 用户名固定（重复跑时 e2e/rbac.spec.ts 走登录分支），经 env 传给 spec。
const e2eOwner = "e2eowner";
process.env.E2E_OWNER = e2eOwner;

export default defineConfig({
  testDir: "./e2e",
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: "http://localhost:3101",
    trace: "retain-on-failure",
  },
  webServer: {
    command: `OWNER_UNION_ID=local:${e2eOwner} RATE_LIMIT_DISABLED=true PGLITE_PATH=.pglite-e2e pnpm exec vite apps/web --port 3101 --strictPort --bypass-lock`,
    port: 3101,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});

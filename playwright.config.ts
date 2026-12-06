import { defineConfig } from "@playwright/test";

/**
 * 浏览器 E2E：起独立 dev server（专用 PGlite 数据目录 .pglite-e2e，
 * 不污染开发库），串行执行——共享一个限流实例（auth 桶 10 次/分钟）。
 */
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
    command:
      "PGLITE_PATH=.pglite-e2e pnpm exec vite apps/web --port 3101 --strictPort --bypass-lock",
    port: 3101,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});

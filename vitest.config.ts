import { defineConfig } from "vitest/config";
import path from "path";

const templateRoot = path.resolve(import.meta.dirname);

export default defineConfig({
  root: templateRoot,
  test: {
    environment: "node",
    include: ["apps/server/**/*.test.ts", "apps/server/**/*.spec.ts"],
    // 每个测试文件各起一个 PGlite（WASM 内嵌 PG），并行过多会内存挤兑
    maxWorkers: 4,
    // PGlite 启动 + 全量迁移需要数秒
    testTimeout: 30000,
    hookTimeout: 30000,
    coverage: {
      provider: "v8",
      include: [
        "apps/server/**/*.ts",
        "packages/ai/**/*.ts",
        "packages/contracts/**/*.ts",
        "packages/db/**/*.ts",
      ],
      exclude: [
        "**/*.test.ts",
        "**/*.spec.ts",
        // 测试辅助（非源码）
        "apps/server/test-utils.ts",
        // 构建期生成的内嵌资源清单
        "apps/server/embedded-assets.ts",
      ],
      reporter: ["text", "json-summary", "html"],
    },
  },
});

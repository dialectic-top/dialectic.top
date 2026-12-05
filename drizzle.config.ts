import "dotenv/config";
import { defineConfig } from "drizzle-kit";

const connectionString = process.env.DATABASE_URL;

// 未配置 DATABASE_URL 时默认操作本地 PGlite 数据目录（与运行时 fallback 一致）
const usePglite = !connectionString || process.env.DB_DRIVER === "pglite";

export default defineConfig({
  schema: "./packages/db/schema.ts",
  out: "./packages/db/migrations",
  dialect: "postgresql",
  ...(usePglite
    ? {
        driver: "pglite",
        dbCredentials: { url: process.env.PGLITE_PATH || "./.pglite-data" },
      }
    : { dbCredentials: { url: connectionString } }),
});

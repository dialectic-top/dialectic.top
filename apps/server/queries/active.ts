import * as pgSchema from "@dialectic/db/schema";
import { env } from "../lib/env";

/**
 * 数据库方言已统一为 PostgreSQL（MySQL/SQLite/D1 已于 2026-12 移除）。
 * Node 运行时未配置 DATABASE_URL（或显式 DB_DRIVER=pglite）时使用
 * PGlite（WASM 内嵌 PG）作为零依赖本地库；Workers 走 Neon HTTP 驱动。
 */
export function isPglite(): boolean {
  return env.dbDriver === "pglite" || env.databaseUrl === "";
}

/** The active schema. PostgreSQL everywhere — Node, PGlite and Workers. */
export const schema = pgSchema;

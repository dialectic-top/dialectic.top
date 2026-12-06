import fs from "node:fs";
import path from "node:path";
import {
  drizzle as drizzlePg,
  type PostgresJsDatabase,
} from "drizzle-orm/postgres-js";
import { migrate as migratePg } from "drizzle-orm/postgres-js/migrator";
import {
  drizzle as drizzlePglite,
  type PgliteDatabase,
} from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { sql } from "drizzle-orm";
import { env } from "../lib/env";
import { isPglite } from "./active";
import { fullSchema, rowsOf, type Db } from "./db";

type NodeConnection =
  | { kind: "pglite"; db: PgliteDatabase<typeof fullSchema> }
  | { kind: "postgres"; db: PostgresJsDatabase<typeof fullSchema> };

let connection: NodeConnection | undefined;

function getConnection(): NodeConnection {
  if (!connection) {
    if (isPglite()) {
      const dataDir = process.env.PGLITE_PATH || "./.pglite-data";
      connection = {
        kind: "pglite",
        db: drizzlePglite(dataDir, { schema: fullSchema }),
      };
      console.log(`[db] using PGlite at ${path.resolve(dataDir)}`);
    } else {
      connection = {
        kind: "postgres",
        db: drizzlePg(env.databaseUrl, { schema: fullSchema }),
      };
    }
  }
  return connection;
}

/**
 * Node 运行时的数据库连接（Workers 构建会被重定向到 ./connection-worker）。
 * 默认经 postgres.js 连 DATABASE_URL；本地开发未配置 DATABASE_URL 时
 * 落 PGlite（WASM 内嵌 PG，数据目录 PGLITE_PATH，默认 ./.pglite-data）。
 */
export function getDb(): Db {
  return getConnection().db;
}

// 源码布局（apps/server/queries/）与 esbuild 单文件布局（dist/）下相对深度不同，
// 按存在性探测；Docker 镜像中迁移位于 ./db/migrations。也可用 MIGRATIONS_FOLDER 显式指定。
function resolveMigrationsFolder(): string {
  const candidates = [
    process.env.MIGRATIONS_FOLDER,
    path.resolve(import.meta.dirname, "../../../packages/db/migrations"),
    path.resolve(import.meta.dirname, "../packages/db/migrations"),
    path.resolve(import.meta.dirname, "../db/migrations"),
  ].filter((p): p is string => Boolean(p));
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, "meta/_journal.json"))) return dir;
  }
  return candidates[0];
}

/**
 * 启动时应用 db/migrations 中的迁移（幂等）。Workers 无文件系统，
 * 其 schema 在部署期经 drizzle-kit push 应用，不走这里。
 */
export async function runMigrations(): Promise<void> {
  const conn = getConnection();
  const migrationsFolder = resolveMigrationsFolder();
  if (conn.kind === "pglite") {
    await migratePglite(conn.db, { migrationsFolder });
  } else {
    await migratePg(conn.db, { migrationsFolder });
  }
}

/**
 * 迁移版本校验：库内已应用数（drizzle.__drizzle_migrations）与
 * migrations/meta/_journal.json 的条目数一致才算就绪。
 * 少 → 有未应用的迁移（忘了 db:push / 启动迁移失败）；多 → 库与代码漂移。
 * 仅 Node 运行时可用（需读文件系统）；Workers 由部署期 db:push 保证。
 */
export async function verifyMigrations(): Promise<{
  ok: boolean;
  applied: number;
  expected: number;
}> {
  const journalPath = path.join(
    resolveMigrationsFolder(),
    "meta/_journal.json"
  );
  const journal = JSON.parse(fs.readFileSync(journalPath, "utf-8")) as {
    entries: unknown[];
  };
  const rows = await getDb().execute(
    sql`SELECT id FROM drizzle.__drizzle_migrations`
  );
  const applied = rowsOf(rows).length;
  const expected = journal.entries.length;
  return { ok: applied === expected, applied, expected };
}

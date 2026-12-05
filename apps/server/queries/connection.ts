import fs from "node:fs";
import path from "node:path";
import { drizzle as drizzlePg } from "drizzle-orm/postgres-js";
import { migrate as migratePg } from "drizzle-orm/postgres-js/migrator";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { env } from "../lib/env";
import * as schema from "@dialectic/db/schema";
import * as relations from "@dialectic/db/relations";
import { isPglite } from "./active";

const fullSchema = { ...schema, ...relations };

type PgDb = ReturnType<typeof drizzlePg<typeof fullSchema>>;

let instance: PgDb | undefined;

/**
 * Node 运行时的数据库连接（Workers 构建会被重定向到 ./connection-worker）。
 * 默认经 postgres.js 连 DATABASE_URL；本地开发未配置 DATABASE_URL 时
 * 落 PGlite（WASM 内嵌 PG，数据目录 PGLITE_PATH，默认 ./.pglite-data）。
 */
export function getDb(): PgDb {
  if (!instance) {
    if (isPglite()) {
      const dataDir = process.env.PGLITE_PATH || "./.pglite-data";
      instance = drizzlePglite(dataDir, {
        schema: fullSchema,
      }) as unknown as PgDb;
      console.log(`[db] using PGlite at ${path.resolve(dataDir)}`);
    } else {
      instance = drizzlePg(env.databaseUrl, { schema: fullSchema });
    }
  }
  return instance;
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
  const db = getDb();
  const migrationsFolder = resolveMigrationsFolder();
  if (isPglite()) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await migratePglite(db as any, { migrationsFolder });
  } else {
    await migratePg(db, { migrationsFolder });
  }
}

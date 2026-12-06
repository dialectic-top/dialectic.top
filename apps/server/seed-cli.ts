/**
 * 演示库重置 CLI：清空全部业务表并重新写入演示种子。
 *
 * 由 scripts/reset-demo-db.mjs 经 esbuild 打包后以 node 执行，
 * DATABASE_URL 指向目标库（未设置时回落本地 PGlite）。
 * 仅供演示/开发环境使用——它会无条件清空 public 下所有表。
 */
import { sql } from "drizzle-orm";
import { getDb } from "./queries/connection";
import { rowsOf } from "./queries/db";
import { seedDemoIfEmpty } from "./seed-demo";

const db = getDb();

const tables = rowsOf<{ tablename: string }>(
  await db.execute(
    sql`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`
  )
).map(r => r.tablename);

// 表名拼进 TRUNCATE 语句（sql 模板不支持标识符参数化），先白名单校验
for (const t of tables) {
  if (!/^[a-z_][a-z0-9_]*$/i.test(t)) {
    throw new Error(`unexpected table name: ${t}`);
  }
}

if (tables.length > 0) {
  const list = tables.map(t => `"${t}"`).join(", ");
  await db.execute(sql.raw(`TRUNCATE ${list} RESTART IDENTITY CASCADE`));
  console.log(`[reset] truncated ${tables.length} tables`);
}

await seedDemoIfEmpty();
console.log("[reset] demo data seeded");
process.exit(0);

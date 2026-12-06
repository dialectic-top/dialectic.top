/**
 * 测试辅助：每个测试文件运行在独立进程，各自指向一个全新的临时 PGlite
 * 数据目录并应用全部迁移。env getter 是惰性求值，此处赋值在首次连接前生效。
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

process.env.PGLITE_PATH = mkdtempSync(path.join(tmpdir(), "dialectic-test-"));
process.env.APP_SECRET ??= "vitest-secret";
process.env.APP_ID ??= "vitest-app";

export async function setupTestDb() {
  const { runMigrations, getDb } = await import("./queries/connection");
  const { schema } = await import("./queries/active");
  await runMigrations();
  return { getDb, schema };
}

export async function createTestUser(
  getDb: Awaited<ReturnType<typeof setupTestDb>>["getDb"],
  schema: Awaited<ReturnType<typeof setupTestDb>>["schema"],
  unionId: string,
  name = unionId
): Promise<number> {
  const [row] = await getDb()
    .insert(schema.users)
    .values({ unionId, name })
    .returning({ id: schema.users.id });
  return Number(row.id);
}

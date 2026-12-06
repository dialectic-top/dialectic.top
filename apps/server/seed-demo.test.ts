/**
 * 演示种子测试 —— 空库写入演示数据、幂等不重复
 */
import { describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { setupTestDb } from "./test-utils";
import { rowsOf } from "./queries/db";

const { getDb } = await setupTestDb();
const { seedDemoIfEmpty } = await import("./seed-demo");

async function count(table: string): Promise<number> {
  const rows = rowsOf<{ c: number }>(
    await getDb().execute(sql.raw(`SELECT count(*)::int c FROM "${table}"`))
  );
  return rows[0].c;
}

describe("演示种子", () => {
  it("空库写入 3 个演示话题及其论证与背书", async () => {
    await seedDemoIfEmpty();
    expect(await count("topics")).toBe(3);
    expect(await count("debate_arguments")).toBe(11);
    expect(await count("endorsements")).toBeGreaterThan(0);
    expect(await count("users")).toBe(9); // 编辑部 + 8 个合唱用户
  });

  it("重复执行不重复写入（幂等）", async () => {
    await seedDemoIfEmpty();
    expect(await count("topics")).toBe(3);
    expect(await count("users")).toBe(9);
  });
});

/**
 * 用户查询层测试 —— upsert、OWNER_UNION_ID 提权
 */
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { setupTestDb } from "./test-utils";

process.env.OWNER_UNION_ID = "owner-union";

const { getDb, schema } = await setupTestDb();
const users = await import("./queries/users");

describe("用户", () => {
  it("upsertUser 首次插入、再次调用更新资料", async () => {
    await users.upsertUser({ unionId: "gh:1", name: "初名" });
    const created = await users.findUserByUnionId("gh:1");
    expect(created?.name).toBe("初名");
    expect(created?.role).toBe("user");

    await users.upsertUser({ unionId: "gh:1", name: "改名" });
    const updated = await users.findUserByUnionId("gh:1");
    expect(updated?.name).toBe("改名");
    expect(updated?.id).toBe(created?.id);
  });

  it("OWNER_UNION_ID 匹配的用户获得 admin 角色", async () => {
    await users.upsertUser({ unionId: "owner-union", name: "站长" });
    const owner = await users.findUserByUnionId("owner-union");
    expect(owner?.role).toBe("admin");
  });

  it("findUserByUnionId 未命中返回 undefined", async () => {
    expect(await users.findUserByUnionId("ghost")).toBeUndefined();
  });

  it("外键：删除用户级联删除其积分流水", async () => {
    const [row] = await getDb()
      .insert(schema.users)
      .values({ unionId: "local:doomed" })
      .returning({ id: schema.users.id });
    await getDb()
      .insert(schema.creditTransactions)
      .values({ userId: row.id, amount: 1, reason: "x" });
    await getDb().delete(schema.users).where(eq(schema.users.id, row.id));
    const txs = await getDb().select().from(schema.creditTransactions);
    expect(txs).toHaveLength(0);
  });
});

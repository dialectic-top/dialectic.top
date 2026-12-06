/**
 * 积分写路径测试 —— 在临时目录的 PGlite 上跑真实迁移 + 真实 SQL。
 *
 * 覆盖：
 * - runMigrations 在空库上从零建表（含 0001 的 boolean/FK 迁移）
 * - addCredits 单语句原子写入（余额与流水同生同灭）
 * - spendCredits 余额不足时的条件更新
 * - 外键约束（不存在的用户无法产生流水）
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it, beforeAll } from "vitest";

process.env.PGLITE_PATH = mkdtempSync(
  path.join(tmpdir(), "dialectic-credits-")
);

const { runMigrations, getDb } = await import("./queries/connection");
const { schema } = await import("./queries/active");
const { addCredits, spendCredits, getUserCredits, getCreditTransactions } =
  await import("./queries/credits");

const { users } = schema;

let userId: number;

beforeAll(async () => {
  await runMigrations();
  const [row] = await getDb()
    .insert(users)
    .values({ unionId: "local:tester", name: "测试用户" })
    .returning({ id: users.id });
  userId = Number(row.id);
});

describe("积分（真实 PGlite + 迁移）", () => {
  it("新用户初始积分为 0", async () => {
    expect(await getUserCredits(userId)).toBe(0);
  });

  it("addCredits 同时更新余额并记录流水", async () => {
    const ok = await addCredits({ userId, amount: 100, reason: "recharge" });
    expect(ok).toBe(true);
    expect(await getUserCredits(userId)).toBe(100);

    const txs = await getCreditTransactions(userId);
    expect(txs).toHaveLength(1);
    expect(txs[0].amount).toBe(100);
    expect(txs[0].reason).toBe("recharge");
  });

  it("对不存在的用户 addCredits 不写入任何数据", async () => {
    const ok = await addCredits({ userId: 999999, amount: 50, reason: "x" });
    expect(ok).toBe(false);
    const txs = await getCreditTransactions(999999);
    expect(txs).toHaveLength(0);
  });

  it("spendCredits 余额充足时扣减并记负数流水", async () => {
    const ok = await spendCredits({ userId, amount: 30, reason: "arena" });
    expect(ok).toBe(true);
    expect(await getUserCredits(userId)).toBe(70);

    const txs = await getCreditTransactions(userId);
    expect(txs[0].amount).toBe(-30);
  });

  it("spendCredits 余额不足时整体不生效", async () => {
    const ok = await spendCredits({ userId, amount: 1000, reason: "arena" });
    expect(ok).toBe(false);
    expect(await getUserCredits(userId)).toBe(70);
  });

  it("spendCredits 拒绝非正金额", async () => {
    expect(await spendCredits({ userId, amount: 0, reason: "x" })).toBe(false);
    expect(await spendCredits({ userId, amount: -5, reason: "x" })).toBe(false);
    expect(await getUserCredits(userId)).toBe(70);
  });

  it("外键约束：不能直接给不存在的用户写流水", async () => {
    await expect(
      getDb()
        .insert(schema.creditTransactions)
        .values({ userId: 999999, amount: 1, reason: "orphan" })
    ).rejects.toThrow();
  });
});

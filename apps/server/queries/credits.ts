/**
 * 积分查询层
 */
import { eq, desc, sql } from "drizzle-orm";
import { schema } from "./active";
import { getDb } from "./connection";
import { rowsOf } from "./db";

const { users, creditTransactions } = schema;

// ---------------------------------------------------------------------------
// 积分操作
//
// neon-http（Workers）不支持交互式事务，因此「改余额 + 记流水」合并为单条
// CTE 语句——单语句在 PostgreSQL 中天然原子，且只花一次 HTTP 往返。
// ---------------------------------------------------------------------------

export async function addCredits(data: {
  userId: number;
  amount: number;
  reason: string;
}): Promise<boolean> {
  const result = await getDb().execute(sql`
    WITH updated AS (
      UPDATE ${users}
      SET "credits" = "credits" + ${data.amount}
      WHERE "id" = ${data.userId}
      RETURNING "id"
    )
    INSERT INTO ${creditTransactions} ("userId", "amount", "reason")
    SELECT ${data.userId}, ${data.amount}, ${data.reason}
    FROM updated
    RETURNING "id"
  `);
  // 用户不存在时 CTE 为空，不会写入交易记录
  return rowsOf(result).length > 0;
}

/**
 * 扣减积分：余额不足时整语句不生效（条件更新），返回 false。
 * 并发安全——credits >= amount 的检查与扣减在同一语句内完成。
 */
export async function spendCredits(data: {
  userId: number;
  amount: number;
  reason: string;
}): Promise<boolean> {
  if (data.amount <= 0) return false;
  const result = await getDb().execute(sql`
    WITH updated AS (
      UPDATE ${users}
      SET "credits" = "credits" - ${data.amount}
      WHERE "id" = ${data.userId}
        AND "credits" >= ${data.amount}
      RETURNING "id"
    )
    INSERT INTO ${creditTransactions} ("userId", "amount", "reason")
    SELECT ${data.userId}, ${-data.amount}, ${data.reason}
    FROM updated
    RETURNING "id"
  `);
  return rowsOf(result).length > 0;
}

export async function getUserCredits(userId: number) {
  const rows = await getDb()
    .select({ credits: users.credits })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return rows.at(0)?.credits ?? 0;
}

export async function getCreditTransactions(userId: number) {
  return getDb()
    .select()
    .from(creditTransactions)
    .where(eq(creditTransactions.userId, userId))
    .orderBy(desc(creditTransactions.createdAt))
    .limit(50);
}

// ---------------------------------------------------------------------------
// 用户资料
// ---------------------------------------------------------------------------

export async function getUserProfile(userId: number) {
  const rows = await getDb()
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      avatar: users.avatar,
      role: users.role,
      credits: users.credits,
      freeAgentQuota: users.freeAgentQuota,
      createdAt: users.createdAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return rows.at(0);
}

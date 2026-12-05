/**
 * 积分查询层
 */
import { eq, desc, sql } from "drizzle-orm";
import { schema } from "./active";
import { getDb } from "./connection";

const { users, creditTransactions } = schema;

// ---------------------------------------------------------------------------
// 积分操作
// ---------------------------------------------------------------------------

export async function addCredits(data: {
  userId: number;
  amount: number;
  reason: string;
}) {
  const db = getDb();

  // 记录交易
  await db.insert(creditTransactions).values({
    userId: data.userId,
    amount: data.amount,
    reason: data.reason,
  });

  // 更新用户积分
  await db
    .update(users)
    .set({
      credits: sql`${users.credits} + ${data.amount}`,
    })
    .where(eq(users.id, data.userId));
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

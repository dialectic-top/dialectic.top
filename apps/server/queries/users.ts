import { eq } from "drizzle-orm";
import { schema } from "./active";
import type { InsertUser } from "@dialectic/db/schema";
import { getDb } from "./connection";
import { env } from "../lib/env";

const { users } = schema;

export async function findUserByUnionId(unionId: string) {
  const rows = await getDb()
    .select()
    .from(users)
    .where(eq(users.unionId, unionId))
    .limit(1);
  return rows.at(0);
}

/**
 * 提升为 admin（owner 即时提权用）。只在 unionId 匹配 OWNER_UNION_ID
 * 且当前非 admin 时由 authenticateRequest 调用，平时零开销。
 */
export async function promoteToAdmin(unionId: string) {
  await getDb()
    .update(users)
    .set({ role: "admin" })
    .where(eq(users.unionId, unionId));
}

export async function upsertUser(data: InsertUser) {
  const values = { ...data };
  const updateSet: Partial<InsertUser> = {
    lastSignInAt: new Date(),
    ...data,
  };

  if (
    values.role === undefined &&
    values.unionId &&
    values.unionId === env.ownerUnionId
  ) {
    values.role = "admin";
    updateSet.role = "admin";
  }

  await getDb()
    .insert(users)
    .values(values)
    .onConflictDoUpdate({ target: users.unionId, set: updateSet });
}

import { eq } from "drizzle-orm";
import { schema } from "./active";
import { isSqlite } from "./active";
import type { InsertUser } from "@db/schema";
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

  if (isSqlite()) {
    // SQLite dialect: upsert via ON CONFLICT.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (getDb() as any)
      .insert(users)
      .values(values)
      .onConflictDoUpdate({ target: users.unionId, set: updateSet });
    return;
  }

  await getDb()
    .insert(users)
    .values(values)
    .onDuplicateKeyUpdate({ set: updateSet });
}

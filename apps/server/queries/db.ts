/**
 * 共享的 Drizzle 实例类型与 fullSchema。
 *
 * Node（./connection）与 Workers（./connection-worker）两个连接工厂都返回
 * Db 类型。PgDatabase 基类带受保护成员，因此只有真实的驱动实例
 * （postgres.js / PGlite / neon-http）可赋值给它——不再需要 as 强转，
 * 查询层拿到的仍是带完整 schema 推导的类型。
 */
import type { PgDatabase } from "drizzle-orm/pg-core";
import * as schema from "@dialectic/db/schema";
import * as relations from "@dialectic/db/relations";

export const fullSchema = { ...schema, ...relations };

// 第一泛型是各驱动不同的 QueryResult HKT，查询层不使用，故取 any。
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db = PgDatabase<any, typeof fullSchema>;

/**
 * 各驱动 execute() 的返回形态不同：postgres-js 直接返回行数组，
 * neon-http / PGlite 返回 { rows }。统一取出行数组。
 */
export function rowsOf<T = Record<string, unknown>>(result: unknown): T[] {
  if (Array.isArray(result)) return result as T[];
  const rows = (result as { rows?: unknown[] } | null | undefined)?.rows;
  return (rows ?? []) as T[];
}

/**
 * Cloudflare Workers connection — swapped in for ./connection only in the
 * Workers bundle (see scripts/build-worker.mjs). The Node build never sees
 * this file.
 *
 * Workers 无 TCP，经 Neon serverless driver 的 HTTP 通道访问 PostgreSQL
 * （任何兼容 neon-http 协议的 PG 端点均可，如 Neon / 自建 neon-proxy）。
 * neon-http 每查询一次 HTTP 往返、不支持交互式事务——多步写入须合并为
 * 单条 SQL（CTE），参见 queries/credits.ts。
 * Schema 与迁移在部署期经 drizzle-kit push 应用，本模块不做运行时 DDL。
 */
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import { env } from "../lib/env";
import { fullSchema, type Db } from "./db";

let instance: NeonHttpDatabase<typeof fullSchema> | undefined;

export function getDb(): Db {
  if (!instance) {
    const url = env.databaseUrl;
    if (!url) {
      throw new Error("DATABASE_URL binding is not configured on this Worker");
    }
    instance = drizzle(url, { schema: fullSchema });
  }
  return instance;
}

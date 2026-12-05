/**
 * Cloudflare Workers connection — swapped in for ./connection only in the
 * Workers bundle (see scripts/build-worker.mjs). The Node build never sees
 * this file.
 *
 * Workers 无 TCP，经 Neon serverless driver 的 HTTP 通道访问 PostgreSQL
 * （任何兼容 neon-http 协议的 PG 端点均可，如 Neon / 自建 neon-proxy）。
 * neon-http 每查询一次 HTTP 往返、不支持交互式事务——当前代码无事务使用。
 * Schema 与迁移在部署期经 drizzle-kit push 应用，本模块不做运行时 DDL。
 */
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "@dialectic/db/schema";
import * as relations from "@dialectic/db/relations";
import { env } from "../lib/env";

const fullSchema = { ...schema, ...relations };

// Call sites are typed against ./connection (the Node module), which esbuild
// redirects here only at bundle time; keep this factory loosely typed.
type DrizzleFactory = (
  client: string,
  config: { schema: typeof fullSchema }
) => unknown;

let instance: unknown;

export function getDb(): ReturnType<DrizzleFactory> {
  if (!instance) {
    const url = env.databaseUrl;
    if (!url) {
      throw new Error("DATABASE_URL binding is not configured on this Worker");
    }
    instance = drizzle(url, { schema: fullSchema });
  }
  return instance;
}

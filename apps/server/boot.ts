import { Hono } from "hono";
import type { Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { HttpBindings } from "@hono/node-server";
import * as cookie from "cookie";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { appRouter } from "./router";
import { createContext } from "./context";
import { env } from "./lib/env";
import {
  RateLimiter,
  BUCKETS,
  MAX_BATCH,
  procsFromPathname,
  bucketNameForProc,
} from "./lib/ratelimit";
import { verifySessionToken } from "./auth/session";
import { Session } from "@dialectic/contracts/constants";
import {
  createGithubCallbackHandler,
  createGithubStartHandler,
} from "./auth/local-auth";
import { Paths } from "@dialectic/contracts/constants";

const app = new Hono<{ Bindings: HttpBindings }>();

app.use(bodyLimit({ maxSize: 50 * 1024 * 1024 }));
app.get(Paths.githubOauthStart, createGithubStartHandler());
app.get(Paths.githubOauthCallback, createGithubCallbackHandler());

// --- 限流 -----------------------------------------------------------------
// 登录用户按 unionId 计桶（同 NAT 多用户互不挤占），匿名按 IP。
// Workers 上为单 isolate 近似限流，见 lib/ratelimit.ts。
const rateLimiter = new RateLimiter();

// 可信代理边界：Workers 上 cf-connecting-ip 由平台注入、客户端不可伪造；
// Node 仅在显式声明位于可信反代之后（TRUSTED_PROXY=true）时采信
// x-forwarded-for，否则回落 socket 对端地址，防伪造头部绕过限流。
async function requestIdentity(c: Context<{ Bindings: HttpBindings }>) {
  const headers = c.req.raw.headers;
  const token = cookie.parseCookie(headers.get("cookie") || "")[
    Session.cookieName
  ];
  if (token) {
    const claim = await verifySessionToken(token);
    if (claim) return `u:${claim.unionId}`;
  }
  let ip: string | undefined;
  if (typeof __WORKER_BUILD__ !== "undefined") {
    ip = headers.get("cf-connecting-ip") ?? undefined;
  } else if (env.trustedProxy) {
    ip = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  }
  ip ??= c.env?.incoming?.socket?.remoteAddress;
  return `ip:${ip ?? "unknown"}`;
}

app.use("/api/trpc/*", async (c, next) => {
  const procs = procsFromPathname(new URL(c.req.url).pathname);
  if (procs.length === 0 || procs.length > MAX_BATCH) {
    return c.json({ error: "Bad Request" }, 400);
  }
  if (!env.rateLimitDisabled) {
    const identity = await requestIdentity(c);
    // 批量请求按过程逐个计费：任一过程超限即整体拒绝
    for (const proc of procs) {
      const bucket = bucketNameForProc(proc);
      const verdict = rateLimiter.check(
        `${bucket}:${identity}`,
        BUCKETS[bucket]
      );
      if (!verdict.allowed) {
        c.header("Retry-After", String(Math.ceil(verdict.retryAfterMs / 1000)));
        return c.json({ error: "Too Many Requests" }, 429);
      }
    }
  }
  await next();
});

// Readiness: DB 可达且迁移版本一致才算就绪（反代/编排器据此接流量）。
// Workers 无文件系统，迁移校验跳过（schema 由部署期 db:push 保证）。
app.get("/api/health/ready", async c => {
  const report: Record<string, unknown> = { ready: false, ts: Date.now() };
  try {
    const conn = await import("./queries/connection");
    const { sql } = await import("drizzle-orm");
    await conn.getDb().execute(sql`SELECT 1`);
    report.dbConnect = true;
    if (typeof conn.verifyMigrations === "function") {
      const v = await conn.verifyMigrations();
      report.migrations = v;
      report.ready = v.ok;
    } else {
      report.migrations = "skipped (worker runtime)";
      report.ready = true;
    }
  } catch (err) {
    report.dbConnect = false;
    report.error =
      err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  }
  return c.json(report, report.ready ? 200 : 503);
});

// Liveness + diagnostics: reports database reachability and schema state.
app.get("/api/health", async c => {
  const report: Record<string, unknown> = { ok: false, ts: Date.now() };
  try {
    const { getDb } = await import("./queries/connection");
    const { isPglite } = await import("./queries/active");
    const { rowsOf } = await import("./queries/db");
    const { sql } = await import("drizzle-orm");
    const db = getDb();
    await db.execute(sql`SELECT 1`);
    report.driver = isPglite() ? "pglite" : "postgres";
    const tables = await db.execute(
      sql`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`
    );
    const rows = rowsOf<{ table_name?: string; TABLE_NAME?: string }>(tables);
    report.dbConnect = true;
    report.tables = rows.map(r => r.table_name ?? r.TABLE_NAME);
    report.ok = true;
  } catch (err) {
    report.dbConnect = false;
    report.error =
      err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  }
  return c.json(report, report.ok ? 200 : 500);
});
app.use("/api/trpc/*", async c => {
  return fetchRequestHandler({
    endpoint: "/api/trpc",
    req: c.req.raw,
    router: appRouter,
    createContext,
  });
});
app.all("/api/*", c => c.json({ error: "Not Found" }, 404));

export default app;

// Defined only by the Cloudflare Workers bundle (scripts/build-worker.mjs).
// The inline typeof check folds to `if (false ...)` there, so the bundler
// drops this whole Node-only block — including its dynamic imports of
// @hono/node-server, fs and the postgres.js / PGlite drivers.
declare const __WORKER_BUILD__: boolean | undefined;

if (typeof __WORKER_BUILD__ === "undefined") {
  // Node-only：先加载 .env（Workers 打包时此块被整体 tree-shake，
  // dotenv/config 经 build-worker.mjs 重定向到空 shim 兜底）。
  await import("dotenv/config");

  // Idempotent bootstrap (dev 与 production 都执行)：应用迁移，库为空时
  // 写入演示数据。Fail-soft: 数据库暂时不可达时仍提供前端，
  // 但 readiness（/api/health/ready）会在迁移校验不过时持续 503。
  try {
    const { runMigrations, verifyMigrations } =
      await import("./queries/connection");
    await runMigrations();
    const v = await verifyMigrations();
    if (!v.ok) {
      console.error(
        `[bootstrap] migration drift: applied=${v.applied} expected=${v.expected}`
      );
    }
    const { seedDemoIfEmpty } = await import("./seed-demo");
    await seedDemoIfEmpty();
  } catch (err) {
    console.error("[bootstrap] database bootstrap failed:", err);
  }
}

if (typeof __WORKER_BUILD__ === "undefined" && env.isProduction) {
  // 生产 fail-fast：触发 required() 校验，关键配置缺失即抛错拒启动
  void env.appSecret;
  if (env.dbDriver !== "pglite") void env.databaseUrl;

  const { serve } = await import("@hono/node-server");
  const { serveStaticFiles } = await import("./lib/vite");
  serveStaticFiles(app);

  const port = parseInt(process.env.PORT || "3000");
  serve({ fetch: app.fetch, port }, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}

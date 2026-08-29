import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { HttpBindings } from "@hono/node-server";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { appRouter } from "./router";
import { createContext } from "./context";
import { env } from "./lib/env";
import {
  createGithubCallbackHandler,
  createGithubStartHandler,
} from "./local-auth";
import { Paths } from "@contracts/constants";

const app = new Hono<{ Bindings: HttpBindings }>();

app.use(bodyLimit({ maxSize: 50 * 1024 * 1024 }));
app.get(Paths.githubOauthStart, createGithubStartHandler());
app.get(Paths.githubOauthCallback, createGithubCallbackHandler());

// Diagnostic: reports database reachability and schema state.
app.get("/api/health", async c => {
  const report: Record<string, unknown> = { ok: false, ts: Date.now() };
  try {
    const { getDb } = await import("./queries/connection");
    const { isSqlite } = await import("./queries/active");
    const { sql } = await import("drizzle-orm");
    const db = getDb();
    let tableRows: Array<Record<string, string>>;
    if (isSqlite()) {
      // await is a no-op for the sync better-sqlite3 driver and required
      // for the async D1 driver used on Cloudflare Workers.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await (db as any).run(sql`SELECT 1`);
      report.driver = "sqlite";
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      tableRows = await (db as any).all(
        sql`SELECT name FROM sqlite_master WHERE type = 'table'`
      );
    } else {
      await db.execute(sql`SELECT 1`);
      report.driver = "mysql";
      const tables = await db.execute(
        sql`SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE()`
      );
      tableRows = tables[0] as unknown as Array<Record<string, string>>;
    }
    report.dbConnect = true;
    report.tables = (tableRows ?? []).map(
      r => r.table_name ?? r.TABLE_NAME ?? r.name
    );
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
// @hono/node-server, fs and the native better-sqlite3 driver.
declare const __WORKER_BUILD__: boolean | undefined;

if (typeof __WORKER_BUILD__ === "undefined" && env.isProduction) {
  const { serve } = await import("@hono/node-server");
  const { serveStaticFiles } = await import("./lib/vite");
  serveStaticFiles(app);

  // Idempotent bootstrap: create tables on first boot if missing,
  // then seed demo debates if the arena is empty. Fail-soft: if the
  // database is briefly unreachable, still serve the frontend.
  try {
    const { ensureSchema } = await import("./ensure-schema");
    await ensureSchema();
    const { seedDemoIfEmpty } = await import("./seed-demo");
    await seedDemoIfEmpty();
  } catch (err) {
    console.error("[bootstrap] database bootstrap failed:", err);
  }

  const port = parseInt(process.env.PORT || "3000");
  serve({ fetch: app.fetch, port }, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}

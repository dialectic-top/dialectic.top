import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { HttpBindings } from "@hono/node-server";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { appRouter } from "./router";
import { createContext } from "./context";
import { env } from "./lib/env";
import { createOAuthCallbackHandler } from "./kimi/auth";
import { Paths } from "@contracts/constants";

const app = new Hono<{ Bindings: HttpBindings }>();

app.use(bodyLimit({ maxSize: 50 * 1024 * 1024 }));
app.get(Paths.oauthCallback, createOAuthCallbackHandler());

// Diagnostic: reports database reachability and schema state.
app.get("/api/health", async (c) => {
  const report: Record<string, unknown> = { ok: false, ts: Date.now() };
  try {
    const { getDb } = await import("./queries/connection");
    const { sql } = await import("drizzle-orm");
    const db = getDb();
    await db.execute(sql`SELECT 1`);
    report.dbConnect = true;
    const tables = await db.execute(
      sql`SELECT table_name FROM information_schema.tables WHERE table_schema = DATABASE()`,
    );
    report.tables = ((tables[0] as unknown as Array<Record<string, string>>) ?? []).map(
      (r) => r.table_name ?? r.TABLE_NAME,
    );
    report.ok = true;
  } catch (err) {
    report.dbConnect = false;
    report.error = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  }
  return c.json(report, report.ok ? 200 : 500);
});
app.use("/api/trpc/*", async (c) => {
  return fetchRequestHandler({
    endpoint: "/api/trpc",
    req: c.req.raw,
    router: appRouter,
    createContext,
  });
});
app.all("/api/*", (c) => c.json({ error: "Not Found" }, 404));

export default app;

if (env.isProduction) {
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

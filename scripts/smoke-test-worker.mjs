/**
 * Local smoke test for the Workers bundle (dist-worker/worker.js).
 * Backs the D1 binding with better-sqlite3 (same SQLite dialect) after
 * applying deploy/d1-init.sql, then exercises key routes.
 */
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// --- 1. Prepare a SQLite database with schema + demo seed ----------------
const dbFile = path.join(root, "dist-worker/smoke-test.sqlite");
fs.rmSync(dbFile, { force: true });
const sqlite = new Database(dbFile);
sqlite.exec(fs.readFileSync(path.join(root, "deploy/d1-init.sql"), "utf8"));

// --- 2. Minimal D1Database shim over better-sqlite3 ----------------------
function stmt2d1(stmt, bound) {
  return {
    bind(...args) {
      return stmt2d1(stmt, args);
    },
    async run() {
      const info = stmt.run(...(bound ?? []));
      return {
        success: true,
        meta: {
          changes: info.changes,
          last_row_id: Number(info.lastInsertRowid ?? 0),
          duration: 0,
        },
      };
    },
    async all() {
      const rows = stmt.all(...(bound ?? []));
      return { success: true, results: rows, meta: { duration: 0 } };
    },
    async first(colName) {
      const row = stmt.get(...(bound ?? []));
      if (row == null) return null;
      if (colName) return row[colName];
      return row;
    },
    async raw() {
      const rows = stmt.raw().all(...(bound ?? []));
      return rows;
    },
  };
}

const d1 = {
  prepare(query) {
    return stmt2d1(sqlite.prepare(query), null);
  },
  async batch(stmts) {
    const out = [];
    for (const s of stmts) out.push(await s.all());
    return out;
  },
  withSession() {
    return this;
  },
};

// --- 3. Call the Worker ---------------------------------------------------
const worker = (await import("../dist-worker/worker.js")).default;

const bindings = {
  DB: d1,
  APP_ID: "test-app-id",
  APP_SECRET: "test-secret-test-secret-test-secret",
  KIMI_AUTH_URL: "https://auth.kimi.com",
  KIMI_OPEN_URL: "https://open.kimi.com",
  OWNER_UNION_ID: "d1q3sgljqed7ignv7cjg",
  NODE_ENV: "production",
};

const ctx = { waitUntil() {} };

async function call(pathname, accept) {
  const res = await worker.fetch(
    new Request(`https://dialectic.example.workers.dev${pathname}`, {
      headers: accept ? { accept } : {},
    }),
    bindings,
    ctx,
  );
  const text = await res.text();
  return { status: res.status, body: text.slice(0, 400) };
}

const results = {};
results.health = await call("/api/health");
results.ping = await call("/api/trpc/ping");
results.topicList = await call(
  `/api/trpc/debate.list?batch=1&input=${encodeURIComponent("{}")}`,
);
results.topicGet = await call(
  `/api/trpc/debate.get?batch=1&input=${encodeURIComponent(
    JSON.stringify({ 0: { json: { id: 1 } } }),
  )}`,
);
results.stats = await call("/api/trpc/debate.stats?batch=1&input=%7B%7D");
results.spaFallback = await call("/topic/1", "text/html");
results.unknownAsset = await call("/favicon.ico");

console.log(JSON.stringify(results, null, 2));

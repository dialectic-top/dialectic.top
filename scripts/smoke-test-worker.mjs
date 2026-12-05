/**
 * Local smoke test for the Workers bundle (dist-worker/worker.js).
 *
 * The Worker talks to PostgreSQL over the Neon HTTP driver, so this test
 * needs a real database endpoint. Provide one via SMOKE_DATABASE_URL
 * (e.g. a local docker postgres or a Neon branch); without it the test
 * exits early with a skip notice.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const databaseUrl = process.env.SMOKE_DATABASE_URL;
if (!databaseUrl) {
  console.log(
    "SKIP: SMOKE_DATABASE_URL not set — the Workers bundle talks to " +
      "PostgreSQL over HTTP (Neon driver), no offline shim is available.\n" +
      "Point it at any reachable postgres:// URL to run the smoke test."
  );
  process.exit(0);
}

const bundle = path.join(root, "dist-worker/worker.js");
if (!fs.existsSync(bundle)) {
  console.error(
    "dist-worker/worker.js not found — run pnpm build:worker first"
  );
  process.exit(1);
}

// --- Call the Worker ------------------------------------------------------
const worker = (await import(bundle)).default;

const bindings = {
  DATABASE_URL: databaseUrl,
  APP_ID: "test-app-id",
  APP_SECRET: "test-secret-test-secret-test-secret",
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
    ctx
  );
  const text = await res.text();
  return { status: res.status, body: text.slice(0, 400) };
}

const results = {};
results.health = await call("/api/health");
results.ping = await call("/api/trpc/ping");
results.topicList = await call(
  `/api/trpc/debate.list?batch=1&input=${encodeURIComponent("{}")}`
);
results.topicGet = await call(
  `/api/trpc/debate.get?batch=1&input=${encodeURIComponent(
    JSON.stringify({ 0: { json: { id: 1 } } })
  )}`
);
results.stats = await call("/api/trpc/debate.stats?batch=1&input=%7B%7D");
results.spaFallback = await call("/topic/1", "text/html");
results.unknownAsset = await call("/favicon.ico");

console.log(JSON.stringify(results, null, 2));

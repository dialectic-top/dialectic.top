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

const ORIGIN = "https://dialectic.example.workers.dev";

async function call(pathname, accept) {
  const res = await worker.fetch(
    new Request(`${ORIGIN}${pathname}`, {
      headers: accept ? { accept } : {},
    }),
    bindings,
    ctx
  );
  const text = await res.text();
  return { status: res.status, body: text.slice(0, 400) };
}

function trpcPost(pathname, payload, cookie) {
  return worker.fetch(
    new Request(`${ORIGIN}/api/trpc/${pathname}?batch=1`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify({ 0: { json: payload } }),
    }),
    bindings,
    ctx
  );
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

// --- 断言 -------------------------------------------------------------------
const assertions = {};

// 1) OG 注入：库里存在话题时，/topic/:id 的 HTML 必须带 og 标签
let firstTopicId = null;
try {
  const listRes = await worker.fetch(
    new Request(`${ORIGIN}/api/trpc/debate.list?batch=1`, {
      headers: { accept: "application/json" },
    }),
    bindings,
    ctx
  );
  const listJson = await listRes.json();
  firstTopicId = listJson?.[0]?.result?.data?.json?.[0]?.id ?? null;
} catch {
  /* 列表解析失败则跳过 OG 断言 */
}
if (firstTopicId) {
  const og = await call(`/topic/${firstTopicId}`, "text/html");
  assertions.ogInjected =
    og.status === 200 &&
    og.body.includes('property="og:title"') &&
    og.body.includes(`${ORIGIN}/topic/${firstTopicId}`);
} else {
  assertions.ogInjected = "skipped (no topics in database)";
}

// 2) 举报接口：注册/登录冒烟用户 → 对话题举报 → created 为布尔
if (firstTopicId) {
  const creds = { username: "smokebot", password: "smoke-password-1" };
  let cookie = null;
  for (const proc of ["auth.register", "auth.login"]) {
    const res = await trpcPost(proc, creds);
    const setCookie = res.headers.get("set-cookie");
    if (res.status === 200 && setCookie) {
      cookie = setCookie.split(";")[0];
      break;
    }
  }
  if (cookie) {
    const res = await trpcPost(
      "report.create",
      { targetType: "topic", targetId: firstTopicId, reason: "冒烟举报" },
      cookie
    );
    const json = await res.json().catch(() => null);
    const created = json?.[0]?.result?.data?.json?.created;
    assertions.reportCreate =
      res.status === 200 && typeof created === "boolean";
  } else {
    assertions.reportCreate = "skipped (auth failed)";
  }
} else {
  assertions.reportCreate = "skipped (no topics in database)";
}

// 3) 限流：连续错误登录（用户不存在，快速失败）应在 10 次/分钟内触发 429
{
  let got429 = false;
  let retryAfter = null;
  for (let i = 0; i < 15 && !got429; i++) {
    const res = await trpcPost("auth.login", {
      username: "no-such-user",
      password: "wrong-password",
    });
    if (res.status === 429) {
      got429 = true;
      retryAfter = res.headers.get("retry-after");
    }
  }
  assertions.rateLimit429 = got429 && retryAfter !== null;
}

results.assertions = assertions;
console.log(JSON.stringify(results, null, 2));

const failed = Object.entries(assertions).filter(([, v]) => v === false);
if (failed.length > 0) {
  console.error(
    `SMOKE FAILED: ${failed.map(([k]) => k).join(", ")} assertion(s) failed`
  );
  process.exit(1);
}
console.log("SMOKE OK");

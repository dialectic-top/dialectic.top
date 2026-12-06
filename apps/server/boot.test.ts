/**
 * 入口层测试 —— boot.ts 组装的 Hono app：
 * 健康检查、tRPC 挂载、404 兜底、会话 Cookie 认证、限流 429。
 * import boot 即触发 bootstrap（临时 PGlite 上跑迁移 + 种子）。
 */
import { describe, expect, it } from "vitest";
import "./test-utils";

// 防仓库 .env 的 DATABASE_URL 干扰（boot 会加载 dotenv，dotenv 不覆盖已有值）
process.env.DB_DRIVER = "pglite";

const { default: app } = await import("./boot");

function trpcPost(path: string, body: unknown, cookie?: string) {
  return app.request(`/api/trpc/${path}?batch=1`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify({ "0": { json: body } }),
  });
}

describe("boot 入口层", () => {
  it("GET /api/health 报告 PGlite 驱动与表清单", async () => {
    const res = await app.request("/api/health");
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ok: boolean;
      driver: string;
      tables: string[];
    };
    expect(body.ok).toBe(true);
    expect(body.driver).toBe("pglite");
    expect(body.tables).toContain("topics");
    expect(body.tables).toContain("reports");
  });

  it("GET /api/health/ready 迁移一致时就绪", async () => {
    const res = await app.request("/api/health/ready");
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      ready: boolean;
      migrations: { ok: boolean; applied: number; expected: number };
    };
    expect(body.ready).toBe(true);
    expect(body.migrations.ok).toBe(true);
    expect(body.migrations.applied).toBe(body.migrations.expected);
    expect(body.migrations.expected).toBeGreaterThan(0);
  });

  it("未知 API 路径返回 404 JSON", async () => {
    const res = await app.request("/api/nonexistent");
    expect(res.status).toBe(404);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("Not Found");
  });

  it("tRPC 挂载点可用（公开查询经 HTTP 走通）", async () => {
    const res = await app.request("/api/trpc/debate.stats?batch=1");
    expect(res.status).toBe(200);
    const body = (await res.json()) as [
      { result: { data: { json: unknown } } },
    ];
    expect(body[0].result.data.json).toBeDefined();
  });

  it("注册后会话 Cookie 可通过 requestIdentity 认证", async () => {
    const res = await trpcPost("auth.register", {
      username: "bootsmoke",
      password: "password123",
    });
    expect(res.status).toBe(200);
    const setCookie = res.headers.get("set-cookie") ?? "";
    const cookie = setCookie.split(";")[0];
    expect(cookie).toContain("kimi_sid=");

    const me = await app.request("/api/trpc/auth.me?batch=1", {
      headers: { cookie },
    });
    expect(me.status).toBe(200);
    const body = (await me.json()) as [
      { result: { data: { json: { unionId: string } } } },
    ];
    expect(body[0].result.data.json.unionId).toBe("local:bootsmoke");
  });

  it("连续错误登录触发 429 并带 Retry-After", async () => {
    let limited: Response | null = null;
    // auth 桶 10 次/分钟，上面的 register 已占 1 次
    for (let i = 0; i < 15 && !limited; i++) {
      const res = await trpcPost("auth.login", {
        username: "bootsmoke",
        password: "wrong-password",
      });
      if (res.status === 429) limited = res;
    }
    expect(limited).not.toBeNull();
    expect(limited!.headers.get("retry-after")).toBeTruthy();
    const body = (await limited!.json()) as { error: string };
    expect(body.error).toBe("Too Many Requests");
  });

  it("批量过程数超上限返回 400（不计桶）", async () => {
    const procs = Array.from({ length: 11 }, () => "debate.stats").join(",");
    const res = await app.request(`/api/trpc/${procs}?batch=1`);
    expect(res.status).toBe(400);
  });

  it("批量请求按过程逐个计费：默认桶被放大消耗后 429", async () => {
    // default 桶 300 次/分钟；每批 10 个过程计 10 次，31 批内必限流
    // （若按请求计费则需 300 批）
    const procs = Array.from({ length: 10 }, () => "debate.stats").join(",");
    let limited: Response | null = null;
    for (let i = 0; i < 31 && !limited; i++) {
      const res = await app.request(`/api/trpc/${procs}?batch=1`);
      if (res.status === 429) limited = res;
    }
    expect(limited).not.toBeNull();
    expect(limited!.headers.get("retry-after")).toBeTruthy();
  });
});

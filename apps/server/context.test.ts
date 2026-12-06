/**
 * tRPC context 构造与会话 cookie 选项测试
 */
import { describe, expect, it } from "vitest";
import { setupTestDb } from "./test-utils";

await setupTestDb();
const { createContext } = await import("./context");
const { signSessionToken } = await import("./auth/session");
const { upsertUser } = await import("./queries/users");
const { getSessionCookieOptions } = await import("./lib/cookies");
const { Session } = await import("@dialectic/contracts/constants");

function reqWith(headers: Record<string, string>) {
  // createContext 只消费 req 与 resHeaders；info 字段构造从略
  return {
    req: new Request("http://localhost/api/trpc", { headers }),
    resHeaders: new Headers(),
  } as Parameters<typeof createContext>[0];
}

describe("createContext", () => {
  it("无 cookie：匿名上下文（不抛错）", async () => {
    const ctx = await createContext(reqWith({}));
    expect(ctx.user).toBeUndefined();
  });

  it("有效会话 cookie：解析出用户", async () => {
    await upsertUser({ unionId: "local:ctxuser", name: "上下文" });
    const token = await signSessionToken({
      unionId: "local:ctxuser",
      clientId: "vitest-app",
    });
    const ctx = await createContext(
      reqWith({ cookie: `${Session.cookieName}=${token}` })
    );
    expect(ctx.user?.unionId).toBe("local:ctxuser");
  });

  it("伪造 cookie：匿名上下文", async () => {
    const ctx = await createContext(
      reqWith({ cookie: `${Session.cookieName}=forged` })
    );
    expect(ctx.user).toBeUndefined();
  });
});

describe("会话 cookie 选项", () => {
  it("localhost：Lax + 非 secure", () => {
    const opts = getSessionCookieOptions(
      new Headers({ host: "localhost:3000" })
    );
    expect(opts.sameSite).toBe("Lax");
    expect(opts.secure).toBe(false);
    expect(opts.partitioned).toBe(false);
    expect(opts.httpOnly).toBe(true);
  });

  it("生产域名：None + secure + partitioned（CHIPS）", () => {
    const opts = getSessionCookieOptions(
      new Headers({ host: "dialectic.top" })
    );
    expect(opts.sameSite).toBe("None");
    expect(opts.secure).toBe(true);
    expect(opts.partitioned).toBe(true);
  });
});

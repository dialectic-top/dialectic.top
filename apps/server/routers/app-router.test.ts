/**
 * 端到端 tRPC router 测试 —— 真实 router + 真实 PGlite，
 * 覆盖路由层的输入校验、鉴权接线与 cookie 处理。
 */
import { describe, expect, it, beforeAll } from "vitest";
import type { User } from "@dialectic/db/schema";
import { setupTestDb } from "../test-utils";

await setupTestDb();
const { appRouter } = await import("../router");

function anonCtx() {
  return {
    req: new Request("http://localhost/api/trpc"),
    resHeaders: new Headers(),
  };
}

function authedCtx(user: User) {
  return { ...anonCtx(), user };
}

let user: User;

beforeAll(async () => {
  // 经注册路由拿到真实用户（含 cookie 签发路径）
  const caller = appRouter.createCaller(anonCtx());
  const registered = await caller.auth.register({
    username: "routeruser",
    password: "password123",
    name: "路由用户",
  });
  user = registered as User;
});

describe("auth router", () => {
  it("注册成功：返回用户不含 passwordHash，且签发会话 cookie", async () => {
    const ctx = anonCtx();
    const caller = appRouter.createCaller(ctx);
    const u = await caller.auth.register({
      username: "seconduser",
      password: "password123",
    });
    expect(u.unionId).toBe("local:seconduser");
    expect("passwordHash" in u).toBe(false);
    expect(ctx.resHeaders.get("set-cookie")).toContain("kimi_sid=");
  });

  it("重复用户名注册失败", async () => {
    const caller = appRouter.createCaller(anonCtx());
    await expect(
      caller.auth.register({ username: "routeruser", password: "password123" })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("错误密码登录拒绝，正确密码放行", async () => {
    const caller = appRouter.createCaller(anonCtx());
    await expect(
      caller.auth.login({ username: "routeruser", password: "wrong-password" })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    const u = await caller.auth.login({
      username: "routeruser",
      password: "password123",
    });
    expect(u.name).toBe("路由用户");
  });

  it("providers 报告本地登录可用", async () => {
    const caller = appRouter.createCaller(anonCtx());
    const providers = await caller.auth.providers();
    expect(providers.local).toBe(true);
  });

  it("me 返回当前用户，logout 清除 cookie", async () => {
    const ctx = authedCtx(user);
    const caller = appRouter.createCaller(ctx);
    expect((await caller.auth.me()).unionId).toBe("local:routeruser");
    await caller.auth.logout();
    expect(ctx.resHeaders.get("set-cookie")).toContain("kimi_sid=;");
  });
});

describe("debate router", () => {
  it("输入校验：标题过短被拒绝", async () => {
    const caller = appRouter.createCaller(authedCtx(user));
    await expect(
      caller.debate.createTopic({ title: "短", category: "tech" })
    ).rejects.toThrow();
  });

  it("发话题 → 发论证 → 背书 → 计数", async () => {
    const caller = appRouter.createCaller(authedCtx(user));
    const topic = await caller.debate.createTopic({
      title: "路由层集成话题",
      category: "ethics",
    });
    const arg = await caller.debate.postArgument({
      topicId: topic.id,
      side: "synthesis",
      body: "合题发言",
    });
    await caller.debate.toggleEndorse({ argumentId: arg.id });

    const detail = await caller.debate.get({ id: topic.id });
    expect(detail?.arguments[0].endorsementCount).toBe(1);
    expect(detail?.arguments[0].viewerEndorsed).toBe(true);
    expect(detail?.authorName).toBe("路由用户");
  });
});

describe("user router", () => {
  it("profile / recharge / credits / transactions 全链路", async () => {
    const caller = appRouter.createCaller(authedCtx(user));
    const profile = await caller.user.profile();
    expect(profile.credits).toBe(0);

    await caller.user.recharge({ amount: 88 });
    expect(await caller.user.credits()).toBe(88);

    const txs = await caller.user.transactions();
    expect(txs[0]).toMatchObject({ amount: 88, reason: "recharge" });
  });

  it("recharge 拒绝超额输入", async () => {
    const caller = appRouter.createCaller(authedCtx(user));
    await expect(caller.user.recharge({ amount: 10001 })).rejects.toThrow();
  });
});

describe("feed router", () => {
  it("dailyHot 生成并返回系统话题", async () => {
    const caller = appRouter.createCaller(anonCtx());
    const hot = await caller.feed.dailyHot();
    expect(hot?.sourceType).toBe("system");
  });
});

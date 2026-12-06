/**
 * tRPC 过程分级（publicQuery / authedQuery / adminQuery）的鉴权行为测试。
 * 不触库：用内存 ctx 直接调用 caller。
 */
import { describe, expect, it } from "vitest";
import type { User } from "@dialectic/db/schema";
import {
  createRouter,
  publicQuery,
  authedQuery,
  adminQuery,
} from "./middleware";
import type { TrpcContext } from "./context";

const router = createRouter({
  pub: publicQuery.query(() => "public-ok"),
  authed: authedQuery.query(({ ctx }) => ctx.user.unionId),
  admin: adminQuery.query(() => "admin-ok"),
});

function ctxWith(user?: Partial<User>): TrpcContext {
  return {
    req: new Request("http://localhost/api/trpc"),
    resHeaders: new Headers(),
    user: user as User | undefined,
  };
}

describe("tRPC 过程鉴权", () => {
  it("publicQuery 匿名可访问", async () => {
    const caller = router.createCaller(ctxWith());
    expect(await caller.pub()).toBe("public-ok");
  });

  it("authedQuery 匿名拒绝（UNAUTHORIZED）", async () => {
    const caller = router.createCaller(ctxWith());
    await expect(caller.authed()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });

  it("authedQuery 登录后可访问并拿到 narrowed user", async () => {
    const caller = router.createCaller(
      ctxWith({ unionId: "local:alice", role: "user" })
    );
    expect(await caller.authed()).toBe("local:alice");
  });

  it("adminQuery 普通用户拒绝（FORBIDDEN）", async () => {
    const caller = router.createCaller(
      ctxWith({ unionId: "local:alice", role: "user" })
    );
    await expect(caller.admin()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("adminQuery 匿名拒绝（先过认证关，UNAUTHORIZED）", async () => {
    const caller = router.createCaller(ctxWith());
    await expect(caller.admin()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });

  it("adminQuery 管理员可访问", async () => {
    const caller = router.createCaller(
      ctxWith({ unionId: "local:boss", role: "admin" })
    );
    expect(await caller.admin()).toBe("admin-ok");
  });
});

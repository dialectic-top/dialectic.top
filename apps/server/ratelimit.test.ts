/**
 * 限流器单元测试 —— 注入假时钟，不依赖真实时间
 */
import { describe, expect, it } from "vitest";
import {
  RateLimiter,
  BUCKETS,
  MAX_BATCH,
  procsFromPathname,
  bucketNameForProc,
} from "./lib/ratelimit";

function fakeClock(start = 1_000_000) {
  let now = start;
  return {
    now: () => now,
    advance(ms: number) {
      now += ms;
    },
  };
}

describe("RateLimiter 滑动窗口", () => {
  it("限额内放行，超额拒绝并给出 retryAfterMs", () => {
    const clock = fakeClock();
    const limiter = new RateLimiter(clock.now);
    const bucket = { limit: 3, windowMs: 60_000 };

    expect(limiter.check("k", bucket).allowed).toBe(true);
    expect(limiter.check("k", bucket).allowed).toBe(true);
    expect(limiter.check("k", bucket).allowed).toBe(true);

    const denied = limiter.check("k", bucket);
    expect(denied.allowed).toBe(false);
    if (!denied.allowed) {
      // 最早一次命中在窗口起点，需等满整个窗口
      expect(denied.retryAfterMs).toBe(60_000);
    }
  });

  it("窗口滑动后恢复放行", () => {
    const clock = fakeClock();
    const limiter = new RateLimiter(clock.now);
    const bucket = { limit: 2, windowMs: 60_000 };

    limiter.check("k", bucket);
    clock.advance(30_000);
    limiter.check("k", bucket);
    expect(limiter.check("k", bucket).allowed).toBe(false);

    clock.advance(31_000); // 第一次命中滑出窗口
    expect(limiter.check("k", bucket).allowed).toBe(true);
  });

  it("不同 key 独立计数", () => {
    const clock = fakeClock();
    const limiter = new RateLimiter(clock.now);
    const bucket = { limit: 1, windowMs: 60_000 };

    expect(limiter.check("a", bucket).allowed).toBe(true);
    expect(limiter.check("a", bucket).allowed).toBe(false);
    expect(limiter.check("b", bucket).allowed).toBe(true);
  });
});

describe("过程解析与分桶", () => {
  it("认证过程进 auth 桶", () => {
    expect(bucketNameForProc("auth.login")).toBe("auth");
    expect(bucketNameForProc("auth.register")).toBe("auth");
  });

  it("写过程进 write 桶", () => {
    expect(bucketNameForProc("debate.createTopic")).toBe("write");
    expect(bucketNameForProc("agent.list")).toBe("write");
    expect(bucketNameForProc("user.recharge")).toBe("write");
  });

  it("读过程进 default 桶", () => {
    expect(bucketNameForProc("debate.list")).toBe("default");
  });

  it("auth 桶比 write 桶严格", () => {
    expect(BUCKETS.auth.limit).toBeLessThan(BUCKETS.write.limit);
  });
});

describe("批量路径解析", () => {
  it("单过程与批量过程均可解析", () => {
    expect(procsFromPathname("/api/trpc/debate.list")).toEqual(["debate.list"]);
    expect(procsFromPathname("/api/trpc/debate.list,auth.login")).toEqual([
      "debate.list",
      "auth.login",
    ]);
  });

  it("非 tRPC 路径解析为空", () => {
    expect(procsFromPathname("/api/health")).toEqual([]);
  });

  it("批量上限为正数且不大（防单请求放大计费绕过）", () => {
    expect(MAX_BATCH).toBeGreaterThan(0);
    expect(MAX_BATCH).toBeLessThanOrEqual(20);
  });
});

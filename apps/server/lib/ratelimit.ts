/**
 * 内存滑动窗口限流。
 *
 * Node 单进程下精确；Workers 上每个 isolate 一份内存，多 isolate 不共享，
 * 是近似限流（v1 接受，显著抬高爆破/刷屏成本即可）。需要精确全局限流时
 * 再迁 Durable Object / KV。
 *
 * 本模块保持纯函数/纯类，不依赖请求上下文，便于注入时钟做单元测试。
 */

export interface RateBucket {
  limit: number;
  windowMs: number;
}

export const BUCKETS = {
  /** 登录/注册：防口令爆破与批量注册 */
  auth: { limit: 10, windowMs: 60_000 },
  /** 写类过程：防刷屏刷票 */
  write: { limit: 30, windowMs: 60_000 },
  /** 兜底 */
  default: { limit: 300, windowMs: 60_000 },
} as const satisfies Record<string, RateBucket>;

export type BucketName = keyof typeof BUCKETS;

const AUTH_PROCS = new Set(["auth.login", "auth.register"]);

const WRITE_PREFIXES = [
  "debate.createTopic",
  "debate.postArgument",
  "debate.toggleEndorse",
  "agent.",
  "chat.",
  "friend.",
  "invite.",
  "user.recharge",
  "ai.createConfig",
  "ai.deleteConfig",
  "ai.chat",
  "auth.logout",
  "report.",
];

/** 单请求批量过程数上限（httpBatchLink 可在一个 HTTP 请求里塞多个过程） */
export const MAX_BATCH = 10;

/**
 * 从请求路径解析 tRPC 过程列表。httpBatchLink 批量请求的路径形如
 * /api/trpc/a.proc,b.proc。非 tRPC 路径返回空数组。
 */
export function procsFromPathname(pathname: string): string[] {
  const m = /^\/api\/trpc\/(.+)$/.exec(pathname);
  if (!m) return [];
  return m[1].split(",").filter(p => p.length > 0);
}

/** 单过程限流桶判定 */
export function bucketNameForProc(proc: string): BucketName {
  if (AUTH_PROCS.has(proc)) return "auth";
  if (WRITE_PREFIXES.some(w => proc.startsWith(w))) return "write";
  return "default";
}

export type RateVerdict =
  { allowed: true } | { allowed: false; retryAfterMs: number };

export class RateLimiter {
  private hits = new Map<string, number[]>();
  private lastSweep: number;

  constructor(private readonly now: () => number = () => Date.now()) {
    this.lastSweep = now();
  }

  /**
   * 检查并记录一次命中。key 须由调用方带上桶名前缀
   * （如 `auth:ip:1.2.3.4`），使不同桶独立计数。
   */
  check(key: string, bucket: RateBucket): RateVerdict {
    const now = this.now();
    this.sweep(now);
    const list = (this.hits.get(key) ?? []).filter(
      t => now - t < bucket.windowMs
    );
    if (list.length >= bucket.limit) {
      this.hits.set(key, list);
      return {
        allowed: false,
        retryAfterMs: bucket.windowMs - (now - list[0]),
      };
    }
    list.push(now);
    this.hits.set(key, list);
    return { allowed: true };
  }

  /** 惰性全量清扫，防止冷 key 的内存泄漏 */
  private sweep(now: number) {
    if (now - this.lastSweep < 60_000) return;
    this.lastSweep = now;
    const maxWindow = Math.max(...Object.values(BUCKETS).map(b => b.windowMs));
    for (const [k, list] of this.hits) {
      const kept = list.filter(t => now - t < maxWindow);
      if (kept.length === 0) this.hits.delete(k);
      else this.hits.set(k, kept);
    }
  }
}

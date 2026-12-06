/**
 * Runtime-agnostic environment access.
 *
 * - Node (dev server / platform runtime): values come from `process.env`;
 *   `.env` 由 Node 入口在启动时加载（见 boot.ts 的 Node-only 块）。
 * - Cloudflare Workers: `process` does not exist; the worker entry calls
 *   `setRuntimeEnv(bindings)` at the start of every request, and getters
 *   below read from those bindings first.
 *
 * Getters (instead of eager constants) keep module evaluation side-effect
 * free, so importing modules never crashes at Worker startup before the
 * bindings have been installed. 本模块自身不 import dotenv——那是 Node-only
 * 的副作用，会在 Workers 打包时引入 fs。
 */
type RuntimeEnv = Record<string, unknown>;

let runtimeEnv: RuntimeEnv | null = null;

/** Install per-request environment bindings (Cloudflare Workers entry). */
export function setRuntimeEnv(bindings: RuntimeEnv | null | undefined): void {
  if (bindings && typeof bindings === "object") {
    runtimeEnv = bindings;
  }
}

/**
 * Access a raw (non-string) runtime binding — e.g. the D1 database binding
 * or the static-assets Fetcher on Cloudflare Workers. Returns undefined on
 * Node, where bindings do not exist.
 */
export function getRuntimeBinding<T = unknown>(name: string): T | undefined {
  return runtimeEnv?.[name] as T | undefined;
}

function read(name: string): string | undefined {
  const fromRuntime = runtimeEnv?.[name];
  if (typeof fromRuntime === "string" && fromRuntime.length > 0) {
    return fromRuntime;
  }
  try {
    const value = (globalThis as { process?: { env?: Record<string, string> } })
      .process?.env?.[name];
    return typeof value === "string" && value.length > 0 ? value : undefined;
  } catch {
    return undefined;
  }
}

function required(name: string): string {
  const value = read(name);
  if (!value && read("NODE_ENV") === "production") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value ?? "";
}

export const env = {
  get appId() {
    return required("APP_ID");
  },
  get appSecret() {
    return required("APP_SECRET");
  },
  get isProduction() {
    return read("NODE_ENV") === "production";
  },
  get databaseUrl() {
    return required("DATABASE_URL");
  },
  get ownerUnionId() {
    return read("OWNER_UNION_ID") ?? "";
  },
  get dbDriver() {
    return read("DB_DRIVER") ?? "";
  },
  get githubClientId() {
    return read("GITHUB_CLIENT_ID") ?? "";
  },
  /** 部署在可信反向代理之后时置 "true"，限流才采信 x-forwarded-for */
  get trustedProxy() {
    return read("TRUSTED_PROXY") === "true";
  },
  /** 关闭 tRPC 限流：仅浏览器 E2E 使用（套件共享匿名 IP，会挤爆 auth 桶） */
  get rateLimitDisabled() {
    return read("RATE_LIMIT_DISABLED") === "true";
  },
  get githubClientSecret() {
    return read("GITHUB_CLIENT_SECRET") ?? "";
  },
};

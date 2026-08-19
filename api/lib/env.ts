/**
 * Runtime-agnostic environment access.
 *
 * - Node (dev server / platform runtime): values come from `process.env`,
 *   with `.env` loaded by the Node entry point (see api/node-boot.ts).
 * - Cloudflare Workers: `process` does not exist; the worker entry calls
 *   `setRuntimeEnv(bindings)` at the start of every request, and getters
 *   below read from those bindings first.
 *
 * Getters (instead of eager constants) keep module evaluation side-effect
 * free, so importing modules never crashes at Worker startup before the
 * bindings have been installed.
 */
import "dotenv/config";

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
    // eslint-disable-next-line no-undef
    const value = (globalThis as any).process?.env?.[name];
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
  get kimiAuthUrl() {
    return required("KIMI_AUTH_URL");
  },
  get kimiOpenUrl() {
    return required("KIMI_OPEN_URL");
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
  get githubClientSecret() {
    return read("GITHUB_CLIENT_SECRET") ?? "";
  },
};

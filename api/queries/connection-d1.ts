/**
 * Cloudflare D1 connection — swapped in for ./connection only in the Workers
 * bundle (see scripts/build-worker.mjs). The Node build never sees this file.
 *
 * Schema and demo seeding are applied at deploy time through the D1 API, so
 * unlike the better-sqlite3 path this module does no runtime DDL or seeding.
 */
import { drizzle } from "drizzle-orm/d1";
import * as sqliteSchema from "@db/schema-sqlite";
import { getRuntimeBinding } from "../lib/env";

// The D1Database type comes from @cloudflare/workers-types, which this repo
// does not install; keep the factory loosely typed. Call sites are typed
// against ./connection (the Node module), which esbuild redirects here only
// at bundle time.
type DrizzleFactory = (
  client: unknown,
  config: { schema: typeof sqliteSchema },
) => unknown;

let d1Instance: unknown;

export function getDb(): ReturnType<DrizzleFactory> {
  if (!d1Instance) {
    const binding = getRuntimeBinding("DB");
    if (!binding) {
      throw new Error("D1 binding 'DB' is not configured on this Worker");
    }
    d1Instance = (drizzle as unknown as DrizzleFactory)(binding, {
      schema: sqliteSchema,
    });
    console.log("[db] using Cloudflare D1");
  }
  return d1Instance;
}

import * as mysqlSchema from "@db/schema";
import * as sqliteSchema from "@db/schema-sqlite";
import { env } from "../lib/env";

/**
 * Compile-time dialect pin, defined only by the Cloudflare Workers bundle
 * (scripts/build-worker.mjs). It must be a build-time constant because this
 * module selects `schema` at evaluation time, while Worker env bindings are
 * only installed per-request — too late for module-level initializers.
 * Declared (not defined) here so Node builds keep working untouched.
 */
declare const __WORKER_DB_DRIVER__: string | undefined;

/**
 * Dialect switch. Default is the platform MySQL/TiDB. Set DB_DRIVER=sqlite
 * (or DATABASE_URL=sqlite:/path) to run on a local SQLite file — used for
 * testing while the platform database is unreachable. The Cloudflare Workers
 * deployment pins the driver at build time: the D1 driver speaks the SQLite
 * dialect, so all query code paths stay identical.
 */
export function isSqlite(): boolean {
  if (typeof __WORKER_DB_DRIVER__ !== "undefined") {
    return __WORKER_DB_DRIVER__ === "sqlite";
  }
  return (
    env.dbDriver === "sqlite" ||
    (env.databaseUrl ?? "").startsWith("sqlite:")
  );
}

/**
 * The active schema. Typed as the MySQL schema so all call sites keep their
 * type inference; under DB_DRIVER=sqlite the runtime objects are the SQLite
 * tables, which expose identical column names and query-builder shapes.
 */
export const schema = (
  isSqlite() ? sqliteSchema : mysqlSchema
) as typeof mysqlSchema;

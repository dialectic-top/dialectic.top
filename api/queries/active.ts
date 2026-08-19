import "dotenv/config";
import * as mysqlSchema from "@db/schema";
import * as sqliteSchema from "@db/schema-sqlite";

/**
 * Dialect switch. Default is the platform MySQL/TiDB. Set DB_DRIVER=sqlite
 * (or DATABASE_URL=sqlite:/path) to run on a local SQLite file — used for
 * testing while the platform database is unreachable.
 */
export function isSqlite(): boolean {
  return (
    process.env.DB_DRIVER === "sqlite" ||
    (process.env.DATABASE_URL ?? "").startsWith("sqlite:")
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

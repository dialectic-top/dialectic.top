import { drizzle as drizzleMysql } from "drizzle-orm/mysql2";
import { drizzle as drizzleSqlite } from "drizzle-orm/better-sqlite3";
import { createRequire as nodeCreateRequire } from "node:module";
import { env } from "../lib/env";
import * as schema from "@db/schema";
import * as sqliteSchema from "@db/schema-sqlite";
import * as relations from "@db/relations";
import { isSqlite } from "./active";
import { SQLITE_COLUMN_MIGRATIONS, SQLITE_DDL } from "./sqlite-ddl";

const fullSchema = { ...schema, ...relations };

type MysqlDb = ReturnType<typeof drizzleMysql<typeof fullSchema>>;

let mysqlInstance: MysqlDb | undefined;
let sqliteInstance: unknown;

/**
 * better-sqlite3 is a native module: it must NOT be inlined by esbuild, so we
 * load it through a lazily-created require (a non-`require` identifier keeps
 * the bundler from bundling it). It is only ever loaded in SQLite mode.
 */
const lazyRequire = nodeCreateRequire(import.meta.url);

export function getDb(): MysqlDb {
  // SQLite path: testing fallback when the platform database is unreachable.
  // Typed as the MySQL instance — the query-builder surface used across
  // api/queries is identical between the two drivers.
  if (isSqlite()) {
    if (!sqliteInstance) {
      const Database = lazyRequire("better-sqlite3");
      const file = process.env.SQLITE_PATH || "dialectic.sqlite";
      const client = new Database(file);
      client.pragma("journal_mode = WAL");
      // Create tables on THIS file handle, synchronously, right now.
      // Boot-time initialization alone is not enough: the runtime may be
      // multi-replica or have an ephemeral filesystem, so whichever process
      // ends up serving a request must guarantee its own schema.
      client.exec(SQLITE_DDL);
      // Upgrade older database files with columns added after first release.
      for (const stmt of SQLITE_COLUMN_MIGRATIONS) {
        try {
          client.exec(stmt);
        } catch {
          // duplicate column — already migrated
        }
      }
      sqliteInstance = drizzleSqlite(client, { schema: sqliteSchema });
      console.log(`[db] using SQLite at ${file}`);
      // Same rationale for demo content: seed this file if it is empty.
      import("../seed-demo")
        .then((m) => m.seedDemoIfEmpty())
        .catch((e) => console.error("[seed-demo] lazy seed failed", e));
    }
    return sqliteInstance as MysqlDb;
  }

  if (!mysqlInstance) {
    mysqlInstance = drizzleMysql(env.databaseUrl, {
      mode: "planetscale",
      schema: fullSchema,
    });
  }
  return mysqlInstance;
}

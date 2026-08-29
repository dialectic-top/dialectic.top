import { sql } from "drizzle-orm";
import { isSqlite } from "./queries/active";
import { getDb } from "./queries/connection";
import { SQLITE_COLUMN_MIGRATIONS, SQLITE_DDL } from "./queries/sqlite-ddl";

/**
 * Idempotent schema bootstrap for fresh databases.
 *
 * The normal flow is `npm run db:push` during development. As a safety net for
 * the very first production boot (when no migration has been applied yet),
 * we create the tables if — and only if — they are missing. All statements
 * are IF NOT EXISTS, so this never conflicts with drizzle-kit push/migrate.
 *
 * In SQLite mode the schema is additionally created at connection time (see
 * api/queries/connection.ts), so this boot pass is just a warm-up.
 */
const DDL = `
CREATE TABLE IF NOT EXISTS \`users\` (
	\`id\` bigint unsigned AUTO_INCREMENT NOT NULL,
	\`unionId\` varchar(255) NOT NULL,
	\`name\` varchar(255),
	\`email\` varchar(320),
	\`avatar\` text,
	\`role\` enum('user','admin') NOT NULL DEFAULT 'user',
	\`createdAt\` timestamp NOT NULL DEFAULT (now()),
	\`updatedAt\` timestamp NOT NULL DEFAULT (now()),
	\`lastSignInAt\` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT \`users_id\` PRIMARY KEY(\`id\`),
	CONSTRAINT \`users_unionId_unique\` UNIQUE(\`unionId\`)
);
CREATE TABLE IF NOT EXISTS \`topics\` (
	\`id\` bigint unsigned AUTO_INCREMENT NOT NULL,
	\`title\` varchar(255) NOT NULL,
	\`context\` text,
	\`category\` varchar(40) NOT NULL DEFAULT 'general',
	\`authorId\` bigint unsigned NOT NULL,
	\`createdAt\` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT \`topics_id\` PRIMARY KEY(\`id\`)
);
CREATE TABLE IF NOT EXISTS \`debate_arguments\` (
	\`id\` bigint unsigned AUTO_INCREMENT NOT NULL,
	\`topicId\` bigint unsigned NOT NULL,
	\`side\` enum('thesis','antithesis','synthesis') NOT NULL,
	\`body\` text NOT NULL,
	\`authorId\` bigint unsigned NOT NULL,
	\`createdAt\` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT \`debate_arguments_id\` PRIMARY KEY(\`id\`)
);
CREATE TABLE IF NOT EXISTS \`endorsements\` (
	\`id\` bigint unsigned AUTO_INCREMENT NOT NULL,
	\`argumentId\` bigint unsigned NOT NULL,
	\`userId\` bigint unsigned NOT NULL,
	\`createdAt\` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT \`endorsements_id\` PRIMARY KEY(\`id\`),
	CONSTRAINT \`endorsements_argument_user\` UNIQUE(\`argumentId\`,\`userId\`)
);
`;

export async function ensureSchema(): Promise<void> {
  const db = getDb();
  const ddl = isSqlite() ? SQLITE_DDL : DDL;
  for (const stmt of ddl
    .split(";")
    .map(s => s.trim())
    .filter(Boolean)) {
    if (isSqlite()) {
      // better-sqlite3 driver: synchronous .run() instead of .execute()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (db as any).run(sql.raw(stmt));
    } else {
      await db.execute(sql.raw(stmt));
    }
  }
  // Column-level upgrades for databases created before a column existed.
  const colMigrations = isSqlite()
    ? SQLITE_COLUMN_MIGRATIONS
    : MYSQL_COLUMN_MIGRATIONS;
  for (const stmt of colMigrations) {
    try {
      if (isSqlite()) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (db as any).run(sql.raw(stmt));
      } else {
        await db.execute(sql.raw(stmt));
      }
    } catch {
      // duplicate column — already migrated
    }
  }
  console.log("[ensure-schema] schema verified");
}

/** MySQL/MariaDB column upgrades (duplicate-column errors are caught). */
const MYSQL_COLUMN_MIGRATIONS = [
  "ALTER TABLE `users` ADD COLUMN `passwordHash` varchar(255)",
];

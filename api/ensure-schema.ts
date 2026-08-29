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
	\`passwordHash\` varchar(255),
	\`role\` enum('user','admin') NOT NULL DEFAULT 'user',
	\`credits\` bigint unsigned DEFAULT 0,
	\`freeAgentQuota\` int DEFAULT 1,
	\`createdAt\` timestamp NOT NULL DEFAULT (now()),
	\`updatedAt\` timestamp NOT NULL DEFAULT (now()),
	\`lastSignInAt\` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT \`users_id\` PRIMARY KEY(\`id\`),
	CONSTRAINT \`users_unionId_unique\` UNIQUE(\`unionId\`)
);
CREATE TABLE IF NOT EXISTS \`ai_configs\` (
	\`id\` bigint unsigned AUTO_INCREMENT NOT NULL,
	\`userId\` bigint unsigned NOT NULL,
	\`provider\` varchar(40) NOT NULL,
	\`encryptedApiKey\` text NOT NULL,
	\`model\` varchar(100) NOT NULL,
	\`temperature\` varchar(10) DEFAULT '0.7',
	\`systemPrompt\` text,
	\`baseUrl\` varchar(255),
	\`isDefault\` enum('true','false') NOT NULL DEFAULT 'false',
	\`createdAt\` timestamp NOT NULL DEFAULT (now()),
	\`updatedAt\` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT \`ai_configs_id\` PRIMARY KEY(\`id\`)
);
CREATE TABLE IF NOT EXISTS \`agents\` (
	\`id\` bigint unsigned AUTO_INCREMENT NOT NULL,
	\`ownerId\` bigint unsigned NOT NULL,
	\`name\` varchar(255) NOT NULL,
	\`avatar\` text,
	\`persona\` text,
	\`modelProvider\` varchar(40) NOT NULL,
	\`model\` varchar(100) NOT NULL,
	\`temperature\` varchar(10) DEFAULT '0.7',
	\`systemPrompt\` text,
	\`isUndercover\` enum('true','false') NOT NULL DEFAULT 'false',
	\`isActive\` enum('true','false') NOT NULL DEFAULT 'true',
	\`createdAt\` timestamp NOT NULL DEFAULT (now()),
	\`updatedAt\` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT \`agents_id\` PRIMARY KEY(\`id\`)
);
CREATE TABLE IF NOT EXISTS \`friendships\` (
	\`id\` bigint unsigned AUTO_INCREMENT NOT NULL,
	\`requesterId\` bigint unsigned NOT NULL,
	\`addresseeId\` bigint unsigned NOT NULL,
	\`status\` enum('pending','accepted','rejected','blocked') NOT NULL DEFAULT 'pending',
	\`createdAt\` timestamp NOT NULL DEFAULT (now()),
	\`updatedAt\` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT \`friendships_id\` PRIMARY KEY(\`id\`),
	CONSTRAINT \`friendship_pair\` UNIQUE(\`requesterId\`,\`addresseeId\`)
);
CREATE TABLE IF NOT EXISTS \`topics\` (
	\`id\` bigint unsigned AUTO_INCREMENT NOT NULL,
	\`title\` varchar(255) NOT NULL,
	\`context\` text,
	\`category\` varchar(40) NOT NULL DEFAULT 'general',
	\`authorId\` bigint unsigned NOT NULL,
	\`sourceType\` enum('user','system','agent') NOT NULL DEFAULT 'user',
	\`status\` enum('open','closed','scheduled') NOT NULL DEFAULT 'open',
	\`scheduledAt\` timestamp,
	\`hotMeta\` text,
	\`createdAt\` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT \`topics_id\` PRIMARY KEY(\`id\`)
);
CREATE TABLE IF NOT EXISTS \`topic_invites\` (
	\`id\` bigint unsigned AUTO_INCREMENT NOT NULL,
	\`topicId\` bigint unsigned NOT NULL,
	\`inviterId\` bigint unsigned NOT NULL,
	\`inviteeId\` bigint unsigned NOT NULL,
	\`status\` enum('pending','accepted','rejected') NOT NULL DEFAULT 'pending',
	\`createdAt\` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT \`topic_invites_id\` PRIMARY KEY(\`id\`)
);
CREATE TABLE IF NOT EXISTS \`debate_arguments\` (
	\`id\` bigint unsigned AUTO_INCREMENT NOT NULL,
	\`topicId\` bigint unsigned NOT NULL,
	\`side\` enum('thesis','antithesis','synthesis') NOT NULL,
	\`body\` text NOT NULL,
	\`authorId\` bigint unsigned NOT NULL,
	\`isAgent\` enum('true','false') NOT NULL DEFAULT 'false',
	\`agentId\` bigint unsigned,
	\`createdAt\` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT \`debate_arguments_id\` PRIMARY KEY(\`id\`)
);
CREATE TABLE IF NOT EXISTS \`agent_assignments\` (
	\`id\` bigint unsigned AUTO_INCREMENT NOT NULL,
	\`agentId\` bigint unsigned NOT NULL,
	\`topicId\` bigint unsigned NOT NULL,
	\`side\` enum('thesis','antithesis','synthesis') NOT NULL,
	\`isActive\` enum('true','false') NOT NULL DEFAULT 'true',
	\`createdAt\` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT \`agent_assignments_id\` PRIMARY KEY(\`id\`)
);
CREATE TABLE IF NOT EXISTS \`endorsements\` (
	\`id\` bigint unsigned AUTO_INCREMENT NOT NULL,
	\`argumentId\` bigint unsigned NOT NULL,
	\`userId\` bigint unsigned NOT NULL,
	\`createdAt\` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT \`endorsements_id\` PRIMARY KEY(\`id\`),
	CONSTRAINT \`endorsements_argument_user\` UNIQUE(\`argumentId\`,\`userId\`)
);
CREATE TABLE IF NOT EXISTS \`chat_sessions\` (
	\`id\` bigint unsigned AUTO_INCREMENT NOT NULL,
	\`userId\` bigint unsigned NOT NULL,
	\`title\` varchar(255),
	\`agentId\` bigint unsigned,
	\`createdAt\` timestamp NOT NULL DEFAULT (now()),
	\`updatedAt\` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT \`chat_sessions_id\` PRIMARY KEY(\`id\`)
);
CREATE TABLE IF NOT EXISTS \`chat_messages\` (
	\`id\` bigint unsigned AUTO_INCREMENT NOT NULL,
	\`sessionId\` bigint unsigned NOT NULL,
	\`role\` enum('system','user','assistant') NOT NULL,
	\`content\` text NOT NULL,
	\`createdAt\` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT \`chat_messages_id\` PRIMARY KEY(\`id\`)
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
  "ALTER TABLE `users` ADD COLUMN `credits` bigint unsigned DEFAULT 0",
  "ALTER TABLE `users` ADD COLUMN `freeAgentQuota` int DEFAULT 1",
  "ALTER TABLE `topics` ADD COLUMN `sourceType` enum('user','system','agent') DEFAULT 'user'",
  "ALTER TABLE `topics` ADD COLUMN `status` enum('open','closed','scheduled') DEFAULT 'open'",
  "ALTER TABLE `topics` ADD COLUMN `scheduledAt` timestamp",
  "ALTER TABLE `topics` ADD COLUMN `hotMeta` text",
  "ALTER TABLE `debate_arguments` ADD COLUMN `isAgent` enum('true','false') DEFAULT 'false'",
  "ALTER TABLE `debate_arguments` ADD COLUMN `agentId` bigint unsigned",
];

/** SQLite DDL mirror of db/schema.ts — idempotent (IF NOT EXISTS everywhere). */
export const SQLITE_DDL = `
CREATE TABLE IF NOT EXISTS users (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	unionId TEXT NOT NULL UNIQUE,
	name TEXT,
	email TEXT,
	avatar TEXT,
	passwordHash TEXT,
	role TEXT NOT NULL DEFAULT 'user',
	createdAt INTEGER NOT NULL,
	updatedAt INTEGER NOT NULL,
	lastSignInAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS topics (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	title TEXT NOT NULL,
	context TEXT,
	category TEXT NOT NULL DEFAULT 'general',
	authorId INTEGER NOT NULL,
	createdAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS debate_arguments (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	topicId INTEGER NOT NULL,
	side TEXT NOT NULL,
	body TEXT NOT NULL,
	authorId INTEGER NOT NULL,
	createdAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS endorsements (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	argumentId INTEGER NOT NULL,
	userId INTEGER NOT NULL,
	createdAt INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS endorsements_argument_user ON endorsements(argumentId, userId);
`;

/**
 * Column-level upgrades for databases created before a column existed.
 * SQLite has no "ADD COLUMN IF NOT EXISTS"; run each statement and ignore
 * the "duplicate column name" error.
 */
export const SQLITE_COLUMN_MIGRATIONS = [
  `ALTER TABLE users ADD COLUMN passwordHash TEXT`,
];

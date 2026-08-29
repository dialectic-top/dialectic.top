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
	credits INTEGER DEFAULT 0,
	freeAgentQuota INTEGER DEFAULT 1,
	createdAt INTEGER NOT NULL,
	updatedAt INTEGER NOT NULL,
	lastSignInAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS ai_configs (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	userId INTEGER NOT NULL,
	provider TEXT NOT NULL,
	encryptedApiKey TEXT NOT NULL,
	model TEXT NOT NULL,
	temperature TEXT DEFAULT '0.7',
	systemPrompt TEXT,
	baseUrl TEXT,
	isDefault TEXT NOT NULL DEFAULT 'false',
	createdAt INTEGER NOT NULL,
	updatedAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS agents (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	ownerId INTEGER NOT NULL,
	name TEXT NOT NULL,
	avatar TEXT,
	persona TEXT,
	modelProvider TEXT NOT NULL,
	model TEXT NOT NULL,
	temperature TEXT DEFAULT '0.7',
	systemPrompt TEXT,
	isUndercover TEXT NOT NULL DEFAULT 'false',
	isActive TEXT NOT NULL DEFAULT 'true',
	createdAt INTEGER NOT NULL,
	updatedAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS friendships (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	requesterId INTEGER NOT NULL,
	addresseeId INTEGER NOT NULL,
	status TEXT NOT NULL DEFAULT 'pending',
	createdAt INTEGER NOT NULL,
	updatedAt INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS friendship_pair ON friendships(requesterId, addresseeId);
CREATE TABLE IF NOT EXISTS topics (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	title TEXT NOT NULL,
	context TEXT,
	category TEXT NOT NULL DEFAULT 'general',
	authorId INTEGER NOT NULL,
	sourceType TEXT NOT NULL DEFAULT 'user',
	status TEXT NOT NULL DEFAULT 'open',
	scheduledAt INTEGER,
	hotMeta TEXT,
	createdAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS topic_invites (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	topicId INTEGER NOT NULL,
	inviterId INTEGER NOT NULL,
	inviteeId INTEGER NOT NULL,
	status TEXT NOT NULL DEFAULT 'pending',
	createdAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS debate_arguments (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	topicId INTEGER NOT NULL,
	side TEXT NOT NULL,
	body TEXT NOT NULL,
	authorId INTEGER NOT NULL,
	isAgent TEXT NOT NULL DEFAULT 'false',
	agentId INTEGER,
	createdAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS agent_assignments (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	agentId INTEGER NOT NULL,
	topicId INTEGER NOT NULL,
	side TEXT NOT NULL,
	isActive TEXT NOT NULL DEFAULT 'true',
	createdAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS endorsements (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	argumentId INTEGER NOT NULL,
	userId INTEGER NOT NULL,
	createdAt INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS endorsements_argument_user ON endorsements(argumentId, userId);
CREATE TABLE IF NOT EXISTS chat_sessions (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	userId INTEGER NOT NULL,
	title TEXT,
	agentId INTEGER,
	createdAt INTEGER NOT NULL,
	updatedAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS chat_messages (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	sessionId INTEGER NOT NULL,
	role TEXT NOT NULL,
	content TEXT NOT NULL,
	createdAt INTEGER NOT NULL
);
`;

/**
 * Column-level upgrades for databases created before a column existed.
 * SQLite has no "ADD COLUMN IF NOT EXISTS"; run each statement and ignore
 * the "duplicate column name" error.
 */
export const SQLITE_COLUMN_MIGRATIONS = [
  `ALTER TABLE users ADD COLUMN passwordHash TEXT`,
  `ALTER TABLE users ADD COLUMN credits INTEGER DEFAULT 0`,
  `ALTER TABLE users ADD COLUMN freeAgentQuota INTEGER DEFAULT 1`,
  `ALTER TABLE topics ADD COLUMN sourceType TEXT DEFAULT 'user'`,
  `ALTER TABLE topics ADD COLUMN status TEXT DEFAULT 'open'`,
  `ALTER TABLE topics ADD COLUMN scheduledAt INTEGER`,
  `ALTER TABLE topics ADD COLUMN hotMeta TEXT`,
  `ALTER TABLE debate_arguments ADD COLUMN isAgent TEXT DEFAULT 'false'`,
  `ALTER TABLE debate_arguments ADD COLUMN agentId INTEGER`,
];

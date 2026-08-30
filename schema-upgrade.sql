-- ============================================================================
-- Agora 广场政治模式升级 - D1 Schema 更新脚本
-- 执行方式: npx wrangler d1 execute dialectic-db --file=schema-upgrade.sql
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. 新增表 (7张)
-- ---------------------------------------------------------------------------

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

CREATE TABLE IF NOT EXISTS topic_invites (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	topicId INTEGER NOT NULL,
	inviterId INTEGER NOT NULL,
	inviteeId INTEGER NOT NULL,
	status TEXT NOT NULL DEFAULT 'pending',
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

-- ---------------------------------------------------------------------------
-- 2. 现有表增强 (users/topics/debate_arguments)
-- ---------------------------------------------------------------------------

-- users 表增强
ALTER TABLE users ADD COLUMN credits INTEGER DEFAULT 0;
ALTER TABLE users ADD COLUMN freeAgentQuota INTEGER DEFAULT 1;

-- topics 表增强
ALTER TABLE topics ADD COLUMN sourceType TEXT DEFAULT 'user';
ALTER TABLE topics ADD COLUMN status TEXT DEFAULT 'open';
ALTER TABLE topics ADD COLUMN scheduledAt INTEGER;
ALTER TABLE topics ADD COLUMN hotMeta TEXT;

-- debate_arguments 表增强
ALTER TABLE debate_arguments ADD COLUMN isAgent TEXT DEFAULT 'false';
ALTER TABLE debate_arguments ADD COLUMN agentId INTEGER;

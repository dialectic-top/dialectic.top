-- ============================================================================
-- Agora 广场政治模式升级 - D1 Schema 更新脚本 (增量版)
-- 只创建不存在的表，跳过已存在的列
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. 新增表 (7张) - IF NOT EXISTS 会自动跳过已存在的表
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

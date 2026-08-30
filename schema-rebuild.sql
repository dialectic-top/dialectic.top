-- ============================================================================
-- D1 Schema 重建脚本 (安全版本)
-- 用于处理 ALTER TABLE 失败的情况
-- 策略: 创建新表 → 复制数据 → 删除旧表 → 重命名
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. topics 表重建
-- ---------------------------------------------------------------------------

CREATE TABLE topics_new (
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

INSERT INTO topics_new (id, title, context, category, authorId, createdAt)
SELECT id, title, context, category, authorId, createdAt FROM topics;

DROP TABLE topics;
ALTER TABLE topics_new RENAME TO topics;

-- ---------------------------------------------------------------------------
-- 2. users 表重建
-- ---------------------------------------------------------------------------

CREATE TABLE users_new (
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

INSERT INTO users_new (id, unionId, name, email, avatar, passwordHash, role, createdAt, updatedAt, lastSignInAt)
SELECT id, unionId, name, email, avatar, passwordHash, role, createdAt, updatedAt, lastSignInAt FROM users;

DROP TABLE users;
ALTER TABLE users_new RENAME TO users;

-- ---------------------------------------------------------------------------
-- 3. debate_arguments 表重建
-- ---------------------------------------------------------------------------

CREATE TABLE debate_arguments_new (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	topicId INTEGER NOT NULL,
	side TEXT NOT NULL,
	body TEXT NOT NULL,
	authorId INTEGER NOT NULL,
	isAgent TEXT NOT NULL DEFAULT 'false',
	agentId INTEGER,
	createdAt INTEGER NOT NULL
);

INSERT INTO debate_arguments_new (id, topicId, side, body, authorId, createdAt)
SELECT id, topicId, side, body, authorId, createdAt FROM debate_arguments;

DROP TABLE debate_arguments;
ALTER TABLE debate_arguments_new RENAME TO debate_arguments;

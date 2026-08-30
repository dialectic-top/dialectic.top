-- 检查并添加 topics 表增强列
-- D1 支持 ALTER TABLE ADD COLUMN，但不支持 IF NOT EXISTS
-- 如果列已存在会报错，需要逐个尝试

-- topics 表
ALTER TABLE topics ADD COLUMN sourceType TEXT DEFAULT 'user';
ALTER TABLE topics ADD COLUMN status TEXT DEFAULT 'open';
ALTER TABLE topics ADD COLUMN scheduledAt INTEGER;
ALTER TABLE topics ADD COLUMN hotMeta TEXT;

-- users 表
ALTER TABLE users ADD COLUMN credits INTEGER DEFAULT 0;
ALTER TABLE users ADD COLUMN freeAgentQuota INTEGER DEFAULT 1;

-- debate_arguments 表
ALTER TABLE debate_arguments ADD COLUMN isAgent TEXT DEFAULT 'false';
ALTER TABLE debate_arguments ADD COLUMN agentId INTEGER;

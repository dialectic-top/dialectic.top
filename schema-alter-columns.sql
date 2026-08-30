-- topics 表增强列
ALTER TABLE topics ADD COLUMN sourceType TEXT DEFAULT 'user';
ALTER TABLE topics ADD COLUMN status TEXT DEFAULT 'open';
ALTER TABLE topics ADD COLUMN scheduledAt INTEGER;
ALTER TABLE topics ADD COLUMN hotMeta TEXT;

-- users 表增强列
ALTER TABLE users ADD COLUMN credits INTEGER DEFAULT 0;
ALTER TABLE users ADD COLUMN freeAgentQuota INTEGER DEFAULT 1;

-- debate_arguments 表增强列
ALTER TABLE debate_arguments ADD COLUMN isAgent TEXT DEFAULT 'false';
ALTER TABLE debate_arguments ADD COLUMN agentId INTEGER;

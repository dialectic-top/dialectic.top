-- topics 表增强列 (逐个执行，跳过已存在的)
-- SQLite 不支持 IF NOT EXISTS for ALTER TABLE ADD COLUMN
-- 需要手动检查哪些列已存在

-- 先检查 topics 表当前有哪些列:
-- PRAGMA table_info(topics);

-- 如果 sourceType 不存在则添加:
-- ALTER TABLE topics ADD COLUMN sourceType TEXT DEFAULT 'user';

-- 如果 status 不存在则添加:
-- ALTER TABLE topics ADD COLUMN status TEXT DEFAULT 'open';

-- 如果 scheduledAt 不存在则添加:
-- ALTER TABLE topics ADD COLUMN scheduledAt INTEGER;

-- 如果 hotMeta 不存在则添加:
-- ALTER TABLE topics ADD COLUMN hotMeta TEXT;

-- 由于无法条件执行 ALTER TABLE，建议使用以下方式:
-- 1. 创建新表 -> 2. 复制数据 -> 3. 删除旧表 -> 4. 重命名新表

-- 或者使用 D1 的 ensure-schema 机制在 Worker 启动时自动处理

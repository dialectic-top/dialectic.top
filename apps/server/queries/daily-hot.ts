/**
 * 每日热点生成
 */
import { desc, eq } from "drizzle-orm";
import { schema } from "../queries/active";
import { getDb } from "../queries/connection";
import type { Db } from "./db";

const { topics, users } = schema;

const SYSTEM_UNION_ID = "system-daily-hot";

/** topics.authorId 有外键约束，系统话题挂在一个确保存在的系统账号下 */
async function ensureSystemUser(db: Db): Promise<number> {
  const [row] = await db
    .insert(users)
    .values({ unionId: SYSTEM_UNION_ID, name: "每日热点" })
    .onConflictDoUpdate({ target: users.unionId, set: { name: "每日热点" } })
    .returning({ id: users.id });
  return Number(row.id);
}

// 热点话题模板
const HOT_TEMPLATES = [
  {
    title: "人工智能会取代创造性工作吗？",
    context:
      "生成式 AI 已经可以写作、绘画、作曲。争论的焦点不在于它能否模仿创造，而在于模仿与创造之间是否有本质区别。",
    category: "tech",
  },
  {
    title: "中文互联网的表达正在退化吗？",
    context:
      "缩写、谐音、表情包与高度套路化的表达席卷日常语言。这是语言活力的体现，还是思考深度的坍缩？",
    category: "society",
  },
  {
    title: "远程办公会彻底取代集中办公吗？",
    context:
      "疫情加速了远程办公的普及，但许多公司又开始要求员工返回办公室。效率与协作，究竟哪个更重要？",
    category: "economy",
  },
  {
    title: "算法推荐是在丰富还是窄化我们的视野？",
    context:
      "个性化推荐让我们看到更多感兴趣的内容，但也可能将我们困在信息茧房中。这是便利的代价吗？",
    category: "tech",
  },
  {
    title: "全民基本收入（UBI）是可行的解决方案吗？",
    context:
      "自动化可能取代大量工作，UBI 被提议作为社会保障网。它会导致懒惰，还是会释放创造力？",
    category: "economy",
  },
  {
    title: "虚拟偶像会取代真人明星吗？",
    context:
      "永不塌房、永远年轻、完美可控。虚拟偶像的优势显而易见，但真人明星的真实性能被替代吗？",
    category: "art",
  },
  {
    title: "数据隐私与便利，我们必须二选一吗？",
    context:
      "个性化服务需要数据，但数据收集又带来隐私风险。这是零和博弈，还是可以找到平衡点？",
    category: "ethics",
  },
];

/**
 * 生成今日热点话题（如果没有的话）
 */
export async function generateDailyHot() {
  const db = getDb();

  // 检查今天是否已生成热点（取最新一条系统话题）
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const existing = await db
    .select()
    .from(topics)
    .where(eq(topics.sourceType, "system"))
    .orderBy(desc(topics.createdAt))
    .limit(1);

  const lastHot = existing.at(0);
  if (lastHot && lastHot.createdAt.getTime() >= today.getTime()) {
    return { created: false, reason: "Already generated today" };
  }

  // 随机选择一个模板
  const template =
    HOT_TEMPLATES[Math.floor(Math.random() * HOT_TEMPLATES.length)];

  // 创建系统话题
  await db.insert(topics).values({
    title: template.title,
    context: template.context,
    category: template.category,
    authorId: await ensureSystemUser(db),
    sourceType: "system",
    status: "open",
  });

  return { created: true, title: template.title };
}

/**
 * 获取今日热点
 */
export async function getDailyHot() {
  const db = getDb();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const rows = await db
    .select()
    .from(topics)
    .where(eq(topics.sourceType, "system"))
    .orderBy(desc(topics.createdAt))
    .limit(1);

  return rows.at(0);
}

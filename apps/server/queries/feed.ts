/**
 * Feed 查询层 — 热榜 + 话题流
 *
 * 热度算法：score = (arguments_count * 2 + endorsements_count) / hours^1.5
 */
import { desc, eq, sql, and, gte, lt } from "drizzle-orm";
import { schema } from "./active";
import { getDb } from "./connection";
import { publicSpaceOnly } from "./spaces";

const { topics, debateArguments, endorsements, users, spaces } = schema;

// ---------------------------------------------------------------------------
// 热榜
// ---------------------------------------------------------------------------

export async function getHotTopics(opts: {
  timeWindow?: string;
  limit?: number;
}) {
  const { timeWindow = "24h", limit = 20 } = opts;

  // 计算时间窗口
  const now = new Date();
  let since: Date;
  switch (timeWindow) {
    case "24h":
      since = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      break;
    case "7d":
      since = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      break;
    case "30d":
      since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      break;
    default:
      since = new Date(0); // all time
  }

  const db = getDb();

  // 子查询：每个话题的论证数
  const argCounts = db
    .select({
      topicId: debateArguments.topicId,
      count: sql<number>`cast(count(*) as integer)`.as("arg_count"),
    })
    .from(debateArguments)
    .groupBy(debateArguments.topicId)
    .as("arg_counts");

  // 子查询：每个话题的认同数
  const endoCounts = db
    .select({
      topicId: debateArguments.topicId,
      count: sql<number>`cast(count(*) as integer)`.as("endo_count"),
    })
    .from(endorsements)
    .innerJoin(debateArguments, eq(endorsements.argumentId, debateArguments.id))
    .groupBy(debateArguments.topicId)
    .as("endo_counts");

  // 主查询：话题 + 热度计算
  const rows = await db
    .select({
      topic: topics,
      authorName: users.name,
      authorAvatar: users.avatar,
      argCount: sql<number>`coalesce(${argCounts.count}, 0)`,
      endoCount: sql<number>`coalesce(${endoCounts.count}, 0)`,
      score: sql<number>`
        (coalesce(${argCounts.count}, 0) * 2 + coalesce(${endoCounts.count}, 0))
        * 1000.0
        / (
          pow(extract(epoch from (now() - ${topics.createdAt})) / 3600.0, 1.5)
          + 1
        )
      `.as("score"),
    })
    .from(topics)
    .innerJoin(spaces, eq(topics.spaceId, spaces.id))
    .leftJoin(users, eq(topics.authorId, users.id))
    .leftJoin(argCounts, eq(topics.id, argCounts.topicId))
    .leftJoin(endoCounts, eq(topics.id, endoCounts.topicId))
    .where(and(gte(topics.createdAt, since), publicSpaceOnly))
    .orderBy(sql`score desc`)
    .limit(limit);

  return rows.map(r => ({
    ...r.topic,
    authorName: r.authorName ?? null,
    authorAvatar: r.authorAvatar ?? null,
    argCount: r.argCount,
    endoCount: r.endoCount,
    score: Math.round(r.score * 100) / 100,
  }));
}

// ---------------------------------------------------------------------------
// 最新话题
// ---------------------------------------------------------------------------

export async function getLatestTopics(opts: {
  cursor?: number;
  limit?: number;
}) {
  const { cursor, limit = 20 } = opts;

  const db = getDb();

  let query = db
    .select({
      topic: topics,
      authorName: users.name,
      authorAvatar: users.avatar,
      argCount: sql<number>`(
        select cast(count(*) as integer) from ${debateArguments}
        where ${debateArguments.topicId} = ${topics.id}
      )`,
    })
    .from(topics)
    .innerJoin(spaces, eq(topics.spaceId, spaces.id))
    .leftJoin(users, eq(topics.authorId, users.id))
    .orderBy(desc(topics.id))
    .limit(limit);

  if (cursor) {
    query = query.where(
      and(lt(topics.id, cursor), publicSpaceOnly)
    ) as typeof query;
  } else {
    query = query.where(publicSpaceOnly) as typeof query;
  }

  const rows = await query;

  return {
    items: rows.map(r => ({
      ...r.topic,
      authorName: r.authorName ?? null,
      authorAvatar: r.authorAvatar ?? null,
      argCount: r.argCount,
    })),
    nextCursor: rows.length > 0 ? rows[rows.length - 1].topic.id : undefined,
  };
}

// ---------------------------------------------------------------------------
// 按分类筛选
// ---------------------------------------------------------------------------

export async function getTopicsByCategory(opts: {
  category: string;
  cursor?: number;
  limit?: number;
}) {
  const { category, cursor, limit = 20 } = opts;

  const db = getDb();

  const conditions = [eq(topics.category, category), publicSpaceOnly];
  if (cursor) {
    conditions.push(lt(topics.id, cursor));
  }

  const rows = await db
    .select({
      topic: topics,
      authorName: users.name,
      authorAvatar: users.avatar,
      argCount: sql<number>`(
        select cast(count(*) as integer) from ${debateArguments}
        where ${debateArguments.topicId} = ${topics.id}
      )`,
    })
    .from(topics)
    .innerJoin(spaces, eq(topics.spaceId, spaces.id))
    .leftJoin(users, eq(topics.authorId, users.id))
    .where(and(...conditions))
    .orderBy(desc(topics.id))
    .limit(limit);

  return {
    items: rows.map(r => ({
      ...r.topic,
      authorName: r.authorName ?? null,
      authorAvatar: r.authorAvatar ?? null,
      argCount: r.argCount,
    })),
    nextCursor: rows.length > 0 ? rows[rows.length - 1].topic.id : undefined,
  };
}

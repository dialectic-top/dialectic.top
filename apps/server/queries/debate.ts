import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { schema } from "./active";
import type { ArgumentSide } from "@dialectic/contracts/constants";
import { getDb } from "./connection";
import { rowsOf } from "./db";
import { publicSpaceOnly } from "./spaces";
import { assertContentAllowed } from "../moderation";

const { topics, debateArguments, endorsements, users, agents, spaces } = schema;

type SideCounts = Record<ArgumentSide, number>;

function emptySideCounts(): SideCounts {
  return { thesis: 0, antithesis: 0, synthesis: 0 };
}

/**
 * 话题列表（游标分页）。游标为上一页末条 topic.id，按 id 倒序翻页；
 * 计数聚合只覆盖本页话题，避免全表 group by。
 */
export async function listTopics(opts?: {
  cursor?: number;
  limit?: number;
  spaceId?: number;
}) {
  const db = getDb();
  const limit = Math.min(Math.max(opts?.limit ?? 20, 1), 50);

  const topicRows = await db
    .select({
      topic: topics,
      authorName: users.name,
      authorAvatar: users.avatar,
      spaceSlug: spaces.slug,
      spaceName: spaces.name,
    })
    .from(topics)
    .innerJoin(spaces, eq(topics.spaceId, spaces.id))
    .leftJoin(users, eq(topics.authorId, users.id))
    .where(
      and(
        opts?.cursor ? lt(topics.id, opts.cursor) : undefined,
        // 指定空间时过滤该空间（准入校验在路由层，S1）；
        // 聚合视图排除密码空间
        opts?.spaceId !== undefined
          ? eq(topics.spaceId, opts.spaceId)
          : publicSpaceOnly
      )
    )
    .orderBy(desc(topics.id))
    .limit(limit + 1);

  const hasMore = topicRows.length > limit;
  const pageRows = hasMore ? topicRows.slice(0, limit) : topicRows;
  if (pageRows.length === 0) return { items: [], nextCursor: null };

  const pageIds = pageRows.map(r => r.topic.id);

  const sideRows = await db
    .select({
      topicId: debateArguments.topicId,
      side: debateArguments.side,
      count: sql<number>`cast(count(*) as integer)`,
    })
    .from(debateArguments)
    .where(inArray(debateArguments.topicId, pageIds))
    .groupBy(debateArguments.topicId, debateArguments.side);

  const endorseRows = await db
    .select({
      topicId: debateArguments.topicId,
      count: sql<number>`cast(count(*) as integer)`,
    })
    .from(endorsements)
    .innerJoin(debateArguments, eq(endorsements.argumentId, debateArguments.id))
    .where(inArray(debateArguments.topicId, pageIds))
    .groupBy(debateArguments.topicId);

  const sideMap = new Map<number, SideCounts>();
  for (const row of sideRows) {
    const counts = sideMap.get(row.topicId) ?? emptySideCounts();
    counts[row.side] = Number(row.count);
    sideMap.set(row.topicId, counts);
  }
  const endorseMap = new Map<number, number>();
  for (const row of endorseRows) {
    endorseMap.set(row.topicId, Number(row.count));
  }

  const items = pageRows.map(
    ({ topic, authorName, authorAvatar, spaceSlug, spaceName }) => {
      const counts = sideMap.get(topic.id) ?? emptySideCounts();
      return {
        ...topic,
        authorName: authorName ?? null,
        authorAvatar: authorAvatar ?? null,
        spaceSlug,
        spaceName,
        thesisCount: counts.thesis,
        antithesisCount: counts.antithesis,
        synthesisCount: counts.synthesis,
        argumentCount: counts.thesis + counts.antithesis + counts.synthesis,
        endorsementCount: endorseMap.get(topic.id) ?? 0,
      };
    }
  );

  return {
    items,
    nextCursor: hasMore ? pageRows[pageRows.length - 1].topic.id : null,
  };
}

export async function getStats() {
  const db = getDb();
  const [topicRow] = await db
    .select({ count: sql<number>`cast(count(*) as integer)` })
    .from(topics);
  const [argumentRow] = await db
    .select({ count: sql<number>`cast(count(*) as integer)` })
    .from(debateArguments);
  const [endorseRow] = await db
    .select({ count: sql<number>`cast(count(*) as integer)` })
    .from(endorsements);
  return {
    topics: Number(topicRow?.count ?? 0),
    arguments: Number(argumentRow?.count ?? 0),
    endorsements: Number(endorseRow?.count ?? 0),
  };
}

/** OG 注入用的轻量话题元信息（title + context），Node/Workers 双端共用 */
export async function getTopicOgData(topicId: number) {
  const rows = await getDb()
    .select({ title: topics.title, context: topics.context })
    .from(topics)
    .where(eq(topics.id, topicId))
    .limit(1);
  return rows.at(0) ?? null;
}

export async function getTopic(topicId: number, viewerId: number | null) {
  const db = getDb();

  const [topicRow] = await db
    .select({
      topic: topics,
      authorName: users.name,
      authorAvatar: users.avatar,
      spaceSlug: spaces.slug,
      spaceName: spaces.name,
      spaceVisibility: spaces.visibility,
    })
    .from(topics)
    .innerJoin(spaces, eq(topics.spaceId, spaces.id))
    .leftJoin(users, eq(topics.authorId, users.id))
    .where(eq(topics.id, topicId))
    .limit(1);

  if (!topicRow) return null;

  const argumentRows = await db
    .select({
      argument: debateArguments,
      authorName: users.name,
      authorAvatar: users.avatar,
      agentName: agents.name,
      endorsementCount: sql<number>`(
        select cast(count(*) as integer) from ${endorsements}
        where ${endorsements.argumentId} = ${debateArguments.id}
      )`,
    })
    .from(debateArguments)
    .leftJoin(users, eq(debateArguments.authorId, users.id))
    .leftJoin(agents, eq(debateArguments.agentId, agents.id))
    .where(eq(debateArguments.topicId, topicId))
    .orderBy(desc(debateArguments.id));

  let viewerEndorsedIds = new Set<number>();
  if (viewerId) {
    const rows = await db
      .select({ argumentId: endorsements.argumentId })
      .from(endorsements)
      .innerJoin(
        debateArguments,
        eq(endorsements.argumentId, debateArguments.id)
      )
      .where(
        and(
          eq(endorsements.userId, viewerId),
          eq(debateArguments.topicId, topicId)
        )
      );
    viewerEndorsedIds = new Set(rows.map(r => r.argumentId));
  }

  return {
    ...topicRow.topic,
    authorName: topicRow.authorName ?? null,
    authorAvatar: topicRow.authorAvatar ?? null,
    spaceSlug: topicRow.spaceSlug,
    spaceName: topicRow.spaceName,
    spaceVisibility: topicRow.spaceVisibility,
    arguments: argumentRows.map(
      ({
        argument,
        authorName,
        authorAvatar,
        agentName,
        endorsementCount,
      }) => ({
        ...argument,
        authorName: authorName ?? null,
        authorAvatar: authorAvatar ?? null,
        agentName: agentName ?? null,
        endorsementCount: Number(endorsementCount),
        viewerEndorsed: viewerEndorsedIds.has(argument.id),
      })
    ),
  };
}

export async function createTopic(data: {
  title: string;
  context?: string;
  category: string;
  authorId: number;
  spaceId?: number;
}) {
  // 先审后发：标题 + 上下文
  await assertContentAllowed(`${data.title}\n${data.context ?? ""}`, "topic");
  const db = getDb();
  const [row] = await db
    .insert(topics)
    .values({
      title: data.title,
      context: data.context ?? null,
      category: data.category,
      authorId: data.authorId,
      ...(data.spaceId !== undefined ? { spaceId: data.spaceId } : {}),
    })
    .returning({ id: topics.id });
  return { id: Number(row.id) };
}

export async function postArgument(data: {
  topicId: number;
  side: ArgumentSide;
  body: string;
  authorId: number;
}) {
  await assertContentAllowed(data.body, "argument");
  const db = getDb();
  // INSERT ... WHERE EXISTS 把「议题处于 open」的判断并入单条语句——
  // neon-http 不支持交互式事务，先查后写在并发下会与锁帖竞争（项目既有
  // 模式，见 queries/agents.assignAgent）
  const inserted = await db.execute(sql`
    INSERT INTO debate_arguments ("topicId", side, body, "authorId")
    SELECT ${data.topicId}, ${data.side}, ${data.body}, ${data.authorId}
    WHERE EXISTS (
      SELECT 1 FROM topics WHERE id = ${data.topicId} AND status = 'open'
    )
    RETURNING id
  `);
  const rows = rowsOf(inserted);
  if (rows.length === 0) {
    const topic = await db
      .select({ status: topics.status })
      .from(topics)
      .where(eq(topics.id, data.topicId))
      .limit(1)
      .then(r => r.at(0));
    if (!topic) {
      throw new TRPCError({ code: "NOT_FOUND", message: "Topic not found" });
    }
    throw new TRPCError({ code: "FORBIDDEN", message: "Topic is locked" });
  }
  return { id: Number(rows[0].id) };
}

export async function toggleEndorsement(argumentId: number, userId: number) {
  const db = getDb();
  const [existing] = await db
    .select({ id: endorsements.id })
    .from(endorsements)
    .where(
      and(
        eq(endorsements.argumentId, argumentId),
        eq(endorsements.userId, userId)
      )
    )
    .limit(1);

  if (existing) {
    await db.delete(endorsements).where(eq(endorsements.id, existing.id));
    return { endorsed: false };
  }

  await db.insert(endorsements).values({ argumentId, userId });
  return { endorsed: true };
}

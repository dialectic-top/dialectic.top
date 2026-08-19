import { and, desc, eq, sql } from "drizzle-orm";
import { schema } from "./active";
import type { ArgumentSide } from "@contracts/constants";
import { getDb } from "./connection";

const { topics, debateArguments, endorsements, users } = schema;

type SideCounts = Record<ArgumentSide, number>;

function emptySideCounts(): SideCounts {
  return { thesis: 0, antithesis: 0, synthesis: 0 };
}

export async function listTopics() {
  const db = getDb();

  const topicRows = await db
    .select({
      topic: topics,
      authorName: users.name,
      authorAvatar: users.avatar,
    })
    .from(topics)
    .leftJoin(users, eq(topics.authorId, users.id))
    .orderBy(desc(topics.id));

  if (topicRows.length === 0) return [];

  const sideRows = await db
    .select({
      topicId: debateArguments.topicId,
      side: debateArguments.side,
      count: sql<number>`cast(count(*) as signed)`,
    })
    .from(debateArguments)
    .groupBy(debateArguments.topicId, debateArguments.side);

  const endorseRows = await db
    .select({
      topicId: debateArguments.topicId,
      count: sql<number>`cast(count(*) as signed)`,
    })
    .from(endorsements)
    .innerJoin(debateArguments, eq(endorsements.argumentId, debateArguments.id))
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

  return topicRows.map(({ topic, authorName, authorAvatar }) => {
    const counts = sideMap.get(topic.id) ?? emptySideCounts();
    return {
      ...topic,
      authorName: authorName ?? null,
      authorAvatar: authorAvatar ?? null,
      thesisCount: counts.thesis,
      antithesisCount: counts.antithesis,
      synthesisCount: counts.synthesis,
      argumentCount: counts.thesis + counts.antithesis + counts.synthesis,
      endorsementCount: endorseMap.get(topic.id) ?? 0,
    };
  });
}

export async function getStats() {
  const db = getDb();
  const [topicRow] = await db
    .select({ count: sql<number>`cast(count(*) as signed)` })
    .from(topics);
  const [argumentRow] = await db
    .select({ count: sql<number>`cast(count(*) as signed)` })
    .from(debateArguments);
  const [endorseRow] = await db
    .select({ count: sql<number>`cast(count(*) as signed)` })
    .from(endorsements);
  return {
    topics: Number(topicRow?.count ?? 0),
    arguments: Number(argumentRow?.count ?? 0),
    endorsements: Number(endorseRow?.count ?? 0),
  };
}

export async function getTopic(topicId: number, viewerId: number | null) {
  const db = getDb();

  const [topicRow] = await db
    .select({
      topic: topics,
      authorName: users.name,
      authorAvatar: users.avatar,
    })
    .from(topics)
    .leftJoin(users, eq(topics.authorId, users.id))
    .where(eq(topics.id, topicId))
    .limit(1);

  if (!topicRow) return null;

  const argumentRows = await db
    .select({
      argument: debateArguments,
      authorName: users.name,
      authorAvatar: users.avatar,
      endorsementCount: sql<number>`(
        select cast(count(*) as signed) from ${endorsements}
        where ${endorsements.argumentId} = ${debateArguments.id}
      )`,
    })
    .from(debateArguments)
    .leftJoin(users, eq(debateArguments.authorId, users.id))
    .where(eq(debateArguments.topicId, topicId))
    .orderBy(desc(debateArguments.id));

  let viewerEndorsedIds = new Set<number>();
  if (viewerId) {
    const rows = await db
      .select({ argumentId: endorsements.argumentId })
      .from(endorsements)
      .innerJoin(debateArguments, eq(endorsements.argumentId, debateArguments.id))
      .where(
        and(eq(endorsements.userId, viewerId), eq(debateArguments.topicId, topicId)),
      );
    viewerEndorsedIds = new Set(rows.map((r) => r.argumentId));
  }

  return {
    ...topicRow.topic,
    authorName: topicRow.authorName ?? null,
    authorAvatar: topicRow.authorAvatar ?? null,
    arguments: argumentRows.map(({ argument, authorName, authorAvatar, endorsementCount }) => ({
      ...argument,
      authorName: authorName ?? null,
      authorAvatar: authorAvatar ?? null,
      endorsementCount: Number(endorsementCount),
      viewerEndorsed: viewerEndorsedIds.has(argument.id),
    })),
  };
}

/** mysql2 resolves to [ResultSetHeader, fields]; better-sqlite3 to { lastInsertRowid }. */
function insertIdOf(res: unknown): number {
  const r = (Array.isArray(res) ? res[0] : res) as {
    insertId?: number | bigint;
    lastInsertRowid?: number | bigint;
  };
  return Number(r?.insertId ?? r?.lastInsertRowid ?? 0);
}

export async function createTopic(data: {
  title: string;
  context?: string;
  category: string;
  authorId: number;
}) {
  const db = getDb();
  const result = await db.insert(topics).values({
    title: data.title,
    context: data.context ?? null,
    category: data.category,
    authorId: data.authorId,
  });
  return { id: insertIdOf(result) };
}

export async function postArgument(data: {
  topicId: number;
  side: ArgumentSide;
  body: string;
  authorId: number;
}) {
  const db = getDb();
  const result = await db.insert(debateArguments).values({
    topicId: data.topicId,
    side: data.side,
    body: data.body,
    authorId: data.authorId,
  });
  return { id: insertIdOf(result) };
}

export async function toggleEndorsement(argumentId: number, userId: number) {
  const db = getDb();
  const [existing] = await db
    .select({ id: endorsements.id })
    .from(endorsements)
    .where(
      and(eq(endorsements.argumentId, argumentId), eq(endorsements.userId, userId)),
    )
    .limit(1);

  if (existing) {
    await db.delete(endorsements).where(eq(endorsements.id, existing.id));
    return { endorsed: false };
  }

  await db.insert(endorsements).values({ argumentId, userId });
  return { endorsed: true };
}

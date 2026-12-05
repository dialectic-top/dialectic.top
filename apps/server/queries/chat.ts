/**
 * Chat 查询层 — 对话会话 + 消息
 */
import { eq, and, desc, lt } from "drizzle-orm";
import { schema } from "./active";
import { getDb } from "./connection";

const { chatSessions, chatMessages, agents } = schema;

// ---------------------------------------------------------------------------
// 会话管理
// ---------------------------------------------------------------------------

export async function createSession(
  userId: number,
  data: { title?: string; agentId?: number }
) {
  const result = await getDb()
    .insert(chatSessions)
    .values({
      userId,
      title: data.title ?? "新对话",
      agentId: data.agentId ?? null,
    });
  return result;
}

export async function listSessions(userId: number) {
  return getDb()
    .select({
      session: chatSessions,
      agent: agents,
    })
    .from(chatSessions)
    .leftJoin(agents, eq(chatSessions.agentId, agents.id))
    .where(eq(chatSessions.userId, userId))
    .orderBy(desc(chatSessions.updatedAt));
}

export async function getSession(sessionId: number, userId: number) {
  const rows = await getDb()
    .select({
      session: chatSessions,
      agent: agents,
    })
    .from(chatSessions)
    .leftJoin(agents, eq(chatSessions.agentId, agents.id))
    .where(and(eq(chatSessions.id, sessionId), eq(chatSessions.userId, userId)))
    .limit(1);
  return rows.at(0);
}

export async function deleteSession(sessionId: number, userId: number) {
  await getDb()
    .delete(chatSessions)
    .where(
      and(eq(chatSessions.id, sessionId), eq(chatSessions.userId, userId))
    );
}

export async function updateSessionTime(sessionId: number) {
  await getDb()
    .update(chatSessions)
    .set({ updatedAt: new Date() })
    .where(eq(chatSessions.id, sessionId));
}

// ---------------------------------------------------------------------------
// 消息管理
// ---------------------------------------------------------------------------

export async function getMessages(opts: {
  sessionId: number;
  cursor?: number;
  limit?: number;
}) {
  const { sessionId, cursor, limit = 50 } = opts;

  const conditions = [eq(chatMessages.sessionId, sessionId)];
  if (cursor) {
    conditions.push(lt(chatMessages.id, cursor));
  }

  const rows = await getDb()
    .select()
    .from(chatMessages)
    .where(and(...conditions))
    .orderBy(desc(chatMessages.id))
    .limit(limit);

  return {
    items: rows.reverse(), // 按时间正序返回
    nextCursor: rows.length > 0 ? rows[0].id : undefined,
  };
}

export async function saveMessage(data: {
  sessionId: number;
  role: "user" | "assistant" | "system";
  content: string;
}) {
  const result = await getDb().insert(chatMessages).values({
    sessionId: data.sessionId,
    role: data.role,
    content: data.content,
  });
  return result;
}

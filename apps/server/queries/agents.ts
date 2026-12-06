/**
 * Agent 查询层
 *
 * Agent CRUD、派遣、配额检查
 */
import { eq, and, count, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { schema } from "./active";
import { getDb } from "./connection";
import { rowsOf } from "./db";
import { assertContentAllowed } from "../moderation";

const { agents, agentAssignments, users } = schema;

// ---------------------------------------------------------------------------
// Agent CRUD
// ---------------------------------------------------------------------------

export async function listAgents(ownerId: number) {
  return getDb()
    .select()
    .from(agents)
    .where(eq(agents.ownerId, ownerId))
    .orderBy(agents.createdAt);
}

export async function getAgent(id: number, ownerId: number) {
  const rows = await getDb()
    .select()
    .from(agents)
    .where(and(eq(agents.id, id), eq(agents.ownerId, ownerId)))
    .limit(1);
  return rows.at(0);
}

export async function getAgentById(id: number) {
  const rows = await getDb()
    .select()
    .from(agents)
    .where(eq(agents.id, id))
    .limit(1);
  return rows.at(0);
}

/**
 * 创建 Agent（配额原子检查）。INSERT ... SELECT ... WHERE 把「当前数量 <
 * 配额」的判断并入单条语句——neon-http 不支持交互式事务，先查后写在并发
 * 下会双双越过配额。created=false 表示配额已满、未插入。
 */
export async function createAgent(data: {
  ownerId: number;
  aiConfigId?: number;
  name: string;
  persona?: string;
  modelProvider: string;
  model: string;
  temperature?: number;
  systemPrompt?: string;
  isUndercover?: boolean;
}): Promise<{ created: boolean }> {
  const result = await getDb().execute(sql`
    INSERT INTO agents ("ownerId", "aiConfigId", "name", "persona",
                        "modelProvider", "model", "temperature",
                        "systemPrompt", "isUndercover")
    SELECT ${data.ownerId}, ${data.aiConfigId ?? null}, ${data.name},
           ${data.persona ?? null}, ${data.modelProvider}, ${data.model},
           ${data.temperature?.toString() ?? "0.7"},
           ${data.systemPrompt ?? null}, ${data.isUndercover ?? false}
    WHERE (SELECT count(*) FROM agents WHERE "ownerId" = ${data.ownerId})
        < (SELECT "freeAgentQuota" FROM users WHERE id = ${data.ownerId})
    RETURNING id
  `);
  return { created: rowsOf(result).length > 0 };
}

export async function updateAgent(
  id: number,
  ownerId: number,
  data: {
    name?: string;
    persona?: string;
    model?: string;
    temperature?: number;
    systemPrompt?: string;
    isUndercover?: boolean;
    isActive?: boolean;
  }
) {
  const updateData: Record<string, unknown> = {};
  if (data.name !== undefined) updateData.name = data.name;
  if (data.persona !== undefined) updateData.persona = data.persona;
  if (data.model !== undefined) updateData.model = data.model;
  if (data.temperature !== undefined)
    updateData.temperature = data.temperature.toString();
  if (data.systemPrompt !== undefined)
    updateData.systemPrompt = data.systemPrompt;
  if (data.isUndercover !== undefined)
    updateData.isUndercover = data.isUndercover;
  if (data.isActive !== undefined) updateData.isActive = data.isActive;

  await getDb()
    .update(agents)
    .set(updateData)
    .where(and(eq(agents.id, id), eq(agents.ownerId, ownerId)));
}

export async function deleteAgent(id: number, ownerId: number) {
  await getDb()
    .delete(agents)
    .where(and(eq(agents.id, id), eq(agents.ownerId, ownerId)));
}

// ---------------------------------------------------------------------------
// 配额检查
// ---------------------------------------------------------------------------

export async function getAgentCount(ownerId: number): Promise<number> {
  const rows = await getDb()
    .select({ count: count() })
    .from(agents)
    .where(eq(agents.ownerId, ownerId));
  return rows[0]?.count ?? 0;
}

export async function getFreeAgentQuota(ownerId: number): Promise<number> {
  const rows = await getDb()
    .select({ quota: users.freeAgentQuota })
    .from(users)
    .where(eq(users.id, ownerId))
    .limit(1);
  return rows[0]?.quota ?? 1;
}

export async function canCreateAgent(ownerId: number): Promise<boolean> {
  const currentCount = await getAgentCount(ownerId);
  const quota = await getFreeAgentQuota(ownerId);
  return currentCount < quota;
}

// ---------------------------------------------------------------------------
// Agent 派遣
// ---------------------------------------------------------------------------

/**
 * 派遣 Agent 到话题（幂等）。INSERT ... WHERE NOT EXISTS 把「未派遣过」
 * 的判断并入单条语句——neon-http 不支持交互式事务，先查后写在并发下会
 * 重复派遣。已派遣过时对齐立场并返回原记录 id。
 */
export async function assignAgent(data: {
  agentId: number;
  topicId: number;
  side: string;
}): Promise<{ id: number; created: boolean }> {
  const inserted = await getDb().execute(sql`
    INSERT INTO agent_assignments ("agentId", "topicId", "side")
    SELECT ${data.agentId}, ${data.topicId}, ${data.side}
    WHERE NOT EXISTS (
      SELECT 1 FROM agent_assignments
      WHERE "agentId" = ${data.agentId} AND "topicId" = ${data.topicId}
    )
    RETURNING id
  `);
  const insertedRows = rowsOf(inserted);
  if (insertedRows.length > 0) {
    return { id: Number(insertedRows[0].id), created: true };
  }

  const existing = await getDb()
    .select()
    .from(agentAssignments)
    .where(
      and(
        eq(agentAssignments.agentId, data.agentId),
        eq(agentAssignments.topicId, data.topicId)
      )
    )
    .limit(1)
    .then(rows => rows.at(0));
  if (!existing) {
    throw new Error("assignAgent: insert blocked but no existing row found");
  }
  if (existing.side !== data.side) {
    await getDb()
      .update(agentAssignments)
      .set({ side: data.side as "thesis" | "antithesis" | "synthesis" })
      .where(eq(agentAssignments.id, existing.id));
  }
  return { id: existing.id, created: false };
}

export async function unassignAgent(assignmentId: number, ownerId: number) {
  // 验证 assignment 属于用户的 Agent
  const assignment = await getDb()
    .select()
    .from(agentAssignments)
    .where(eq(agentAssignments.id, assignmentId))
    .limit(1)
    .then(rows => rows.at(0));

  if (!assignment) return;

  const agent = await getDb()
    .select()
    .from(agents)
    .where(eq(agents.id, assignment.agentId))
    .limit(1)
    .then(rows => rows.at(0));

  if (agent?.ownerId !== ownerId) return;

  await getDb()
    .delete(agentAssignments)
    .where(eq(agentAssignments.id, assignmentId));
}

export async function listAssignments(ownerId: number, agentId?: number) {
  const conditions = [eq(agents.ownerId, ownerId)];
  if (agentId !== undefined) {
    conditions.push(eq(agentAssignments.agentId, agentId));
  }

  return getDb()
    .select({
      assignment: agentAssignments,
      agent: agents,
    })
    .from(agentAssignments)
    .innerJoin(agents, eq(agentAssignments.agentId, agents.id))
    .where(and(...conditions))
    .orderBy(agentAssignments.createdAt);
}

export async function getAssignment(id: number) {
  const rows = await getDb()
    .select()
    .from(agentAssignments)
    .where(eq(agentAssignments.id, id))
    .limit(1);
  return rows.at(0);
}

// ---------------------------------------------------------------------------
// Agent 发言保存
// ---------------------------------------------------------------------------

export async function saveAgentArgument(data: {
  topicId: number;
  side: string;
  body: string;
  authorId: number;
  agentId: number;
}) {
  // AI 生成内容与 UGC 同标准过审
  await assertContentAllowed(data.body, "agent_argument");
  // 与人类发言同约束：议题锁定时拒绝写入（见 queries/debate.postArgument）
  const inserted = await getDb().execute(sql`
    INSERT INTO debate_arguments ("topicId", side, body, "authorId", "isAgent", "agentId")
    SELECT ${data.topicId}, ${data.side}, ${data.body}, ${data.authorId},
           true, ${data.agentId}
    WHERE EXISTS (
      SELECT 1 FROM topics WHERE id = ${data.topicId} AND status = 'open'
    )
    RETURNING id
  `);
  if (rowsOf(inserted).length === 0) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Topic is locked" });
  }
}

/**
 * Agent 查询层
 *
 * Agent CRUD、派遣、配额检查
 */
import { eq, and, count } from "drizzle-orm";
import { schema } from "./active";
import { getDb } from "./connection";

const { agents, agentAssignments, users, debateArguments } = schema;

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
}) {
  const result = await getDb()
    .insert(agents)
    .values({
      ownerId: data.ownerId,
      aiConfigId: data.aiConfigId,
      name: data.name,
      persona: data.persona,
      modelProvider: data.modelProvider,
      model: data.model,
      temperature: data.temperature?.toString() ?? "0.7",
      systemPrompt: data.systemPrompt,
      isUndercover: data.isUndercover ? "true" : "false",
    });
  return result;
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
    updateData.isUndercover = data.isUndercover ? "true" : "false";
  if (data.isActive !== undefined)
    updateData.isActive = data.isActive ? "true" : "false";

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

export async function assignAgent(data: {
  agentId: number;
  topicId: number;
  side: string;
}) {
  const result = await getDb()
    .insert(agentAssignments)
    .values({
      agentId: data.agentId,
      topicId: data.topicId,
      side: data.side as "thesis" | "antithesis" | "synthesis",
    });
  return result;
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
  const result = await getDb()
    .insert(debateArguments)
    .values({
      topicId: data.topicId,
      side: data.side as "thesis" | "antithesis" | "synthesis",
      body: data.body,
      authorId: data.authorId,
      isAgent: "true",
      agentId: data.agentId,
    });
  return result;
}

/**
 * Agent 查询层测试 —— CRUD、配额、派遣、发言落库、删除后的外键行为
 */
import { describe, expect, it, beforeAll } from "vitest";
import { setupTestDb, createTestUser } from "./test-utils";

const { getDb, schema } = await setupTestDb();
const agents = await import("./queries/agents");
const debate = await import("./queries/debate");

let ownerId: number;
let agentId: number;
let topicId: number;

beforeAll(async () => {
  ownerId = await createTestUser(getDb, schema, "local:owner", "主人");
  topicId = (
    await debate.createTopic({
      title: "派遣场",
      category: "tech",
      authorId: ownerId,
    })
  ).id;
});

describe("Agent CRUD 与配额", () => {
  it("创建并可按属主查询", async () => {
    await agents.createAgent({
      ownerId,
      name: "苏格拉底",
      modelProvider: "deepseek",
      model: "deepseek-chat",
      isUndercover: true,
    });
    const list = await agents.listAgents(ownerId);
    expect(list).toHaveLength(1);
    expect(list[0].isUndercover).toBe(true);
    expect(list[0].isActive).toBe(true); // 默认值
    agentId = list[0].id;
  });

  it("默认免费配额为 1，第二个 Agent 被配额拦住", async () => {
    expect(await agents.getAgentCount(ownerId)).toBe(1);
    expect(await agents.getFreeAgentQuota(ownerId)).toBe(1);
    expect(await agents.canCreateAgent(ownerId)).toBe(false);
  });

  it("updateAgent 布尔字段直接落库", async () => {
    await agents.updateAgent(agentId, ownerId, {
      isUndercover: false,
      isActive: false,
      temperature: 1.2,
    });
    const updated = await agents.getAgent(agentId, ownerId);
    expect(updated?.isUndercover).toBe(false);
    expect(updated?.isActive).toBe(false);
    expect(updated?.temperature).toBe("1.2");
  });

  it("越权访问他人 Agent 返回空", async () => {
    expect(await agents.getAgent(agentId, ownerId + 1000)).toBeUndefined();
  });
});

describe("Agent 派遣与发言", () => {
  it("派遣、列出、回收", async () => {
    await agents.assignAgent({ agentId, topicId, side: "thesis" });
    const list = await agents.listAssignments(ownerId);
    expect(list).toHaveLength(1);
    expect(list[0].assignment.side).toBe("thesis");
    expect(list[0].assignment.isActive).toBe(true);
    expect(list[0].agent.id).toBe(agentId);

    await agents.unassignAgent(list[0].assignment.id, ownerId);
    expect(await agents.listAssignments(ownerId)).toHaveLength(0);
  });

  it("不能回收他人的派遣", async () => {
    await agents.assignAgent({ agentId, topicId, side: "synthesis" });
    const [row] = await agents.listAssignments(ownerId);
    await agents.unassignAgent(row.assignment.id, ownerId + 1000);
    expect(await agents.listAssignments(ownerId)).toHaveLength(1);
  });

  it("saveAgentArgument 落库为 AI 发言", async () => {
    await agents.saveAgentArgument({
      topicId,
      side: "thesis",
      body: "机器的声音",
      authorId: ownerId,
      agentId,
    });
    const detail = await debate.getTopic(topicId, null);
    expect(detail?.arguments[0].isAgent).toBe(true);
    expect(detail?.arguments[0].agentId).toBe(agentId);
  });

  it("删除 Agent 后其发言保留但 agentId 置空（set null）", async () => {
    await agents.deleteAgent(agentId, ownerId);
    const detail = await debate.getTopic(topicId, null);
    expect(detail?.arguments[0].isAgent).toBe(true);
    expect(detail?.arguments[0].agentId).toBeNull();
    expect(await agents.listAgents(ownerId)).toHaveLength(0);
  });
});

describe("配额并发", () => {
  it("并发创建两个 Agent，恰有一个越过配额失败（原子 INSERT）", async () => {
    const uid = await createTestUser(getDb, schema, "local:racer", "并发户");
    const [a, b] = await Promise.all([
      agents.createAgent({
        ownerId: uid,
        name: "甲",
        modelProvider: "deepseek",
        model: "deepseek-chat",
      }),
      agents.createAgent({
        ownerId: uid,
        name: "乙",
        modelProvider: "deepseek",
        model: "deepseek-chat",
      }),
    ]);
    expect([a.created, b.created].filter(Boolean)).toHaveLength(1);
    expect(await agents.getAgentCount(uid)).toBe(1);
  });

  it("配额内创建成功，超额返回 created=false", async () => {
    const uid = await createTestUser(getDb, schema, "local:quota2", "配额户");
    const first = await agents.createAgent({
      ownerId: uid,
      name: "独苗",
      modelProvider: "deepseek",
      model: "deepseek-chat",
    });
    expect(first.created).toBe(true);
    const second = await agents.createAgent({
      ownerId: uid,
      name: "超生",
      modelProvider: "deepseek",
      model: "deepseek-chat",
    });
    expect(second.created).toBe(false);
  });
});

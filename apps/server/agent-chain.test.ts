/**
 * 核心链路集成测试 ——
 * Agent 创建 → 派遣 → 发言（stub AI）→ 话题展示；调教台 preview 试跑。
 * AI 侧用本地 stub HTTP server 模拟 Ollama NDJSON 流，不触外网。
 */
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { eq } from "drizzle-orm";
import type { User } from "@dialectic/db/schema";
import { setupTestDb, createTestUser } from "./test-utils";

const { getDb, schema } = await setupTestDb();
const { appRouter } = await import("./router");
const aiConfigQueries = await import("./queries/ai-config");
const debate = await import("./queries/debate");

const REPLY = "这是 stub AI 的论证。";

let server: Server;
let stubUrl: string;

function caller(userId: number) {
  return appRouter.createCaller({
    req: new Request("http://localhost/api/trpc"),
    resHeaders: new Headers(),
    user: { id: userId, unionId: `local:u${userId}`, role: "user" } as User,
  });
}

async function setupUserWithStubConfig(unionId: string, name: string) {
  const userId = await createTestUser(getDb, schema, unionId, name);
  await aiConfigQueries.createAIConfig({
    userId,
    provider: "ollama",
    apiKey: "unused",
    model: "llama3.1",
    baseUrl: stubUrl,
    isDefault: true,
  });
  const config = (await aiConfigQueries.getDefaultAIConfig(userId))!;
  return { userId, config };
}

beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.method === "POST" && req.url === "/api/chat") {
      res.writeHead(200, { "content-type": "application/x-ndjson" });
      for (const piece of ["这是 stub", " AI 的", "论证。"]) {
        res.write(
          JSON.stringify({ message: { content: piece }, done: false }) + "\n"
        );
      }
      res.end(JSON.stringify({ message: { content: "" }, done: true }) + "\n");
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  stubUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise(resolve => server.close(resolve));
});

describe("Agent 链路", () => {
  it("创建 → 派遣 → 发言 → 话题页可见（带 AI 标识与名称）", async () => {
    const { userId, config } = await setupUserWithStubConfig(
      "local:chain",
      "链路用户"
    );
    const c = caller(userId);
    const topicId = (
      await debate.createTopic({
        title: "链路测试话题",
        category: "general",
        authorId: userId,
      })
    ).id;

    await c.agent.create({ aiConfigId: config.id, name: "链路人" });
    const agent = (await c.agent.list())[0];
    expect(agent.modelProvider).toBe("ollama");

    await c.agent.assign({ agentId: agent.id, topicId, side: "thesis" });
    const assignment = (await c.agent.listAssignments({ agentId: agent.id }))[0]
      .assignment;

    const spoke = await c.agent.speak({ assignmentId: assignment.id });
    expect(spoke.body).toBe(REPLY);

    // 话题详情中发言可见，带 isAgent 与 agentName（AiBadge 数据源）
    const detail = await debate.getTopic(topicId, userId);
    const arg = detail!.arguments.find(a => a.isAgent);
    expect(arg?.body).toBe(REPLY);
    expect(arg?.agentName).toBe("链路人");
    // authorId 记的是派遣者——前端据此展示「@属主」
    expect(arg?.authorName).toBe("链路用户");
    expect(arg?.side).toBe("thesis");
  });

  it("Agent 无绑定配置时回退用户默认配置", async () => {
    const { userId } = await setupUserWithStubConfig(
      "local:chain2",
      "链路用户二"
    );
    // 直接插入无 aiConfigId 的 Agent（走 getDefaultAIConfig 回退）
    const [agent] = await getDb()
      .insert(schema.agents)
      .values({
        ownerId: userId,
        name: "无配置机",
        modelProvider: "ollama",
        model: "llama3.1",
      })
      .returning({ id: schema.agents.id });
    const topicId = (
      await debate.createTopic({
        title: "回退链路话题",
        category: "general",
        authorId: userId,
      })
    ).id;
    const c = caller(userId);
    await c.agent.assign({ agentId: agent.id, topicId, side: "antithesis" });
    const assignment = (await c.agent.listAssignments({ agentId: agent.id }))[0]
      .assignment;
    const spoke = await c.agent.speak({ assignmentId: assignment.id });
    expect(spoke.body).toBe(REPLY);
  });

  it("重复派遣幂等：返回同一 assignment，可改立场", async () => {
    const { userId, config } = await setupUserWithStubConfig(
      "local:chain3",
      "链路用户三"
    );
    const c = caller(userId);
    await c.agent.create({ aiConfigId: config.id, name: "派遣员" });
    const agent = (await c.agent.list())[0];
    const topicId = (
      await debate.createTopic({
        title: "幂等派遣话题",
        category: "general",
        authorId: userId,
      })
    ).id;

    const first = await c.agent.assign({
      agentId: agent.id,
      topicId,
      side: "thesis",
    });
    expect(first.created).toBe(true);

    const again = await c.agent.assign({
      agentId: agent.id,
      topicId,
      side: "antithesis",
    });
    expect(again.created).toBe(false);
    expect(again.assignmentId).toBe(first.assignmentId);

    const assignments = await c.agent.listAssignments({ agentId: agent.id });
    expect(assignments).toHaveLength(1);
    expect(assignments[0].assignment.side).toBe("antithesis");
  });
});

describe("agent.preview 调教试跑", () => {
  it("同一管线生成：返回完整提示词，结果不入库", async () => {
    const { userId, config } = await setupUserWithStubConfig(
      "local:tune",
      "调教用户"
    );
    const c = caller(userId);
    await c.agent.create({
      aiConfigId: config.id,
      name: "试跑员",
      persona: "谨慎的怀疑论者",
    });
    const agent = (await c.agent.list())[0];

    const r = await c.agent.preview({
      agentId: agent.id,
      topicTitle: "自定义试跑话题",
      topicContext: "背景若干",
      side: "antithesis",
    });
    expect(r.body).toBe(REPLY);
    expect(r.systemPrompt).toContain("谨慎的怀疑论者");
    expect(r.systemPrompt).toContain("自定义试跑话题");
    expect(r.systemPrompt).toContain("反方");

    // 试跑不入库：没有任何以该 Agent 名义的发言
    const written = await getDb()
      .select({ id: schema.debateArguments.id })
      .from(schema.debateArguments)
      .where(eq(schema.debateArguments.agentId, agent.id));
    expect(written).toHaveLength(0);
  });

  it("支持真实议题（topicId 路径）", async () => {
    const { userId, config } = await setupUserWithStubConfig(
      "local:tune2",
      "调教用户二"
    );
    const c = caller(userId);
    await c.agent.create({ aiConfigId: config.id, name: "试跑员二" });
    const agent = (await c.agent.list())[0];
    const topicId = (
      await debate.createTopic({
        title: "真实议题试跑",
        category: "general",
        authorId: userId,
      })
    ).id;

    const r = await c.agent.preview({
      agentId: agent.id,
      topicId,
      side: "synthesis",
    });
    expect(r.systemPrompt).toContain("真实议题试跑");
    expect(r.systemPrompt).toContain("合题");
  });

  it("试跑他人的 Agent → NOT_FOUND；缺话题输入 → 参数错误", async () => {
    const { userId, config } = await setupUserWithStubConfig(
      "local:tune3",
      "调教用户三"
    );
    await caller(userId).agent.create({
      aiConfigId: config.id,
      name: "私有试跑员",
    });
    const foreignAgent = (await caller(userId).agent.list())[0];

    const { userId: strangerId } = await setupUserWithStubConfig(
      "local:tune4",
      "路人"
    );
    await expect(
      caller(strangerId).agent.preview({
        agentId: foreignAgent.id,
        topicTitle: "越权试跑",
        side: "thesis",
      })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    await expect(
      caller(strangerId).agent.preview({
        agentId: foreignAgent.id,
        side: "thesis",
      })
    ).rejects.toThrow();
  });
});

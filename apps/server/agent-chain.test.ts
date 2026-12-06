/**
 * 核心链路集成测试 ——
 * Agent 创建 → 派遣 → 发言（stub AI）→ 话题展示；
 * chat.sendMessage 服务端收集 + 双落库（用户消息与 AI 回复）。
 * AI 侧用本地 stub HTTP server 模拟 Ollama NDJSON 流，不触外网。
 */
import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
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
});

describe("chat.sendMessage 持久化", () => {
  it("返回完整文本，用户消息与 AI 回复双落库", async () => {
    const { userId } = await setupUserWithStubConfig(
      "local:chat chain",
      "会话用户"
    );
    const c = caller(userId);
    await c.chat.createSession({ title: "链路会话" });
    const session = (await c.chat.listSessions())[0].session;

    const r = await c.chat.sendMessage({
      sessionId: session.id,
      content: "你好",
    });
    expect(r.body).toBe(REPLY);

    const msgs = await c.chat.getMessages({ sessionId: session.id });
    expect(msgs.items.map(m => m.role)).toEqual(["user", "assistant"]);
    expect(msgs.items[0].content).toBe("你好");
    expect(msgs.items[1].content).toBe(REPLY);
  });

  it("Provider 报错时返回可读错误且不写 assistant 消息", async () => {
    const userId = await createTestUser(
      getDb,
      schema,
      "local:chain-err",
      "错误用户"
    );
    await aiConfigQueries.createAIConfig({
      userId,
      provider: "ollama",
      apiKey: "unused",
      model: "llama3.1",
      baseUrl: `${stubUrl}/missing`, // stub 对此返回 404
      isDefault: true,
    });
    const c = caller(userId);
    await c.chat.createSession({ title: "错误会话" });
    const session = (await c.chat.listSessions())[0].session;
    await expect(
      c.chat.sendMessage({ sessionId: session.id, content: "你好" })
    ).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
    const msgs = await c.chat.getMessages({ sessionId: session.id });
    expect(msgs.items.map(m => m.role)).toEqual(["user"]);
  });
});

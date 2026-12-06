/**
 * Router 错误分支测试 —— agent / chat / friend / invite / ai 各 router 的
 * 越权、不存在、状态冲突分支（caller 模式，不经 HTTP）。
 */
import { describe, expect, it, beforeAll } from "vitest";
import type { User } from "@dialectic/db/schema";
import { eq } from "drizzle-orm";
import { setupTestDb, createTestUser } from "../test-utils";

const { getDb, schema } = await setupTestDb();
const { appRouter } = await import("../router");
const aiConfigQueries = await import("../queries/ai-config");
const debate = await import("../queries/debate");

let aliceId: number;
let bobId: number;
let aliceConfigId: number;
let topicId: number;

function caller(userId: number, role: "user" | "admin" = "user") {
  return appRouter.createCaller({
    req: new Request("http://localhost/api/trpc"),
    resHeaders: new Headers(),
    user: { id: userId, unionId: `local:u${userId}`, role } as User,
  });
}

beforeAll(async () => {
  aliceId = await createTestUser(getDb, schema, "local:alice", "Alice");
  bobId = await createTestUser(getDb, schema, "local:bob", "Bob");
  await aiConfigQueries.createAIConfig({
    userId: aliceId,
    provider: "deepseek",
    apiKey: "sk-test",
    model: "deepseek-chat",
    isDefault: true,
  });
  aliceConfigId = (await aiConfigQueries.getDefaultAIConfig(aliceId))!.id;
  topicId = (
    await debate.createTopic({
      title: "错误分支测试话题",
      category: "general",
      authorId: aliceId,
    })
  ).id;
});

describe("agent router", () => {
  it("获取不存在的 Agent → NOT_FOUND", async () => {
    await expect(
      caller(aliceId).agent.get({ id: 999999 })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("创建 Agent 时 AI 配置不存在 → NOT_FOUND", async () => {
    await expect(
      caller(bobId).agent.create({ aiConfigId: 999999, name: "幻影" })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("超出配额创建 Agent → FORBIDDEN", async () => {
    // 免费配额 1：第一个成功，第二个被拒
    await caller(aliceId).agent.create({
      aiConfigId: aliceConfigId,
      name: "一号机",
    });
    await expect(
      caller(aliceId).agent.create({
        aiConfigId: aliceConfigId,
        name: "二号机",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("派遣不存在的 Agent → NOT_FOUND", async () => {
    await expect(
      caller(aliceId).agent.assign({
        agentId: 999999,
        topicId,
        side: "thesis",
      })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("发言时派遣记录不存在 → NOT_FOUND", async () => {
    await expect(
      caller(aliceId).agent.speak({ assignmentId: 999999 })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("更新/删除/列表走通", async () => {
    const list = await caller(aliceId).agent.list();
    expect(list).toHaveLength(1);
    const agent = list[0];
    await caller(aliceId).agent.update({ id: agent.id, name: "一号机改" });
    expect((await caller(aliceId).agent.get({ id: agent.id })).name).toBe(
      "一号机改"
    );
    // 派遣→取消派遣
    await caller(aliceId).agent.assign({
      agentId: agent.id,
      topicId,
      side: "thesis",
    });
    const assignments = await caller(aliceId).agent.listAssignments({
      agentId: agent.id,
    });
    expect(assignments).toHaveLength(1);
    await caller(aliceId).agent.unassign({
      assignmentId: assignments[0].assignment.id,
    });
    await caller(aliceId).agent.delete({ id: agent.id });
    expect(await caller(aliceId).agent.list()).toHaveLength(0);
  });
});

describe("chat router", () => {
  it("用他人的 Agent 建会话 → NOT_FOUND", async () => {
    // Bob 的 Agent（Bob 配额 1，前面创建失败过，这里现建一个）
    await aiConfigQueries.createAIConfig({
      userId: bobId,
      provider: "deepseek",
      apiKey: "sk-bob",
      model: "deepseek-chat",
      isDefault: true,
    });
    const bobConfig = (await aiConfigQueries.getDefaultAIConfig(bobId))!;
    await caller(bobId).agent.create({
      aiConfigId: bobConfig.id,
      name: "Bob 机",
    });
    const bobAgent = (await caller(bobId).agent.list())[0];

    await expect(
      caller(aliceId).chat.createSession({ agentId: bobAgent.id })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("获取/读取不存在或他人的会话 → NOT_FOUND", async () => {
    await expect(
      caller(aliceId).chat.getSession({ sessionId: 999999 })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      caller(aliceId).chat.getMessages({ sessionId: 999999 })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("未配置 AI 时发消息 → NOT_FOUND", async () => {
    // 新建无 AI 配置的用户
    const carolId = await createTestUser(getDb, schema, "local:carol", "Carol");
    await caller(carolId).chat.createSession({ title: "空谈" });
    const session = (await caller(carolId).chat.listSessions())[0];
    await expect(
      caller(carolId).chat.sendMessage({
        sessionId: session.session.id,
        content: "你好",
      })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("API Key 解密失败 → INTERNAL_SERVER_ERROR", async () => {
    // 直接破坏密文
    await getDb()
      .update(schema.aiConfigs)
      .set({ encryptedApiKey: "not-valid-ciphertext" })
      .where(eq(schema.aiConfigs.id, aliceConfigId));

    await caller(aliceId).chat.createSession({ title: "坏配置" });
    const session = (await caller(aliceId).chat.listSessions())[0];
    await expect(
      caller(aliceId).chat.sendMessage({
        sessionId: session.session.id,
        content: "你好",
      })
    ).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  });

  it("会话 CRUD 走通", async () => {
    const sessions = await caller(bobId).chat.listSessions();
    expect(Array.isArray(sessions)).toBe(true);
  });
});

describe("friend router", () => {
  it("不能加自己为好友 → BAD_REQUEST", async () => {
    await expect(
      caller(aliceId).friend.add({ addresseeId: aliceId })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("重复好友请求 → CONFLICT", async () => {
    await caller(aliceId).friend.add({ addresseeId: bobId });
    await expect(
      caller(aliceId).friend.add({ addresseeId: bobId })
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("请求→接受→列表→删除走通", async () => {
    const requests = await caller(bobId).friend.requests();
    expect(requests.length).toBeGreaterThan(0);
    await caller(bobId).friend.accept({
      friendshipId: requests[0].friendship.id,
    });
    const friends = await caller(aliceId).friend.list();
    expect(friends.some(f => f.friend.id === bobId)).toBe(true);
    await caller(aliceId).friend.remove({ friendId: bobId });
    expect(await caller(aliceId).friend.list()).toHaveLength(0);
  });

  it("搜索用户", async () => {
    const results = await caller(aliceId).friend.search({ query: "Bob" });
    expect(results.some((u: { id: number }) => u.id === bobId)).toBe(true);
  });
});

describe("invite router", () => {
  it("接受不存在的邀请 → NOT_FOUND", async () => {
    await expect(
      caller(bobId).invite.accept({ inviteId: 999999 })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("重复处理邀请 → BAD_REQUEST", async () => {
    await caller(aliceId).invite.create({ topicId, inviteeId: bobId });
    const received = await caller(bobId).invite.listReceived();
    expect(received.length).toBeGreaterThan(0);
    const invite = received[0].invite;
    await caller(bobId).invite.accept({ inviteId: invite.id });
    await expect(
      caller(bobId).invite.accept({ inviteId: invite.id })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    // 拒绝路径同样幂等拒绝
    await caller(aliceId).invite.create({ topicId, inviteeId: bobId });
    const received2 = await caller(bobId).invite.listReceived();
    const pending = received2.find(i => i.invite.status === "pending")!.invite;
    await caller(bobId).invite.reject({ inviteId: pending.id });
    await expect(
      caller(bobId).invite.reject({ inviteId: pending.id })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    const sent = await caller(aliceId).invite.listSent();
    expect(sent.length).toBeGreaterThanOrEqual(2);
  });
});

describe("ai router", () => {
  it("未配置时 chat → NOT_FOUND", async () => {
    const carol = await createTestUser(getDb, schema, "local:carol2", "Carol2");
    await expect(
      caller(carol).ai.chat({ messages: [{ role: "user", content: "hi" }] })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("配置列表与删除走通", async () => {
    const configs = await caller(bobId).ai.listConfigs();
    expect(configs).toHaveLength(1);
    await caller(bobId).ai.deleteConfig({ configId: configs[0].id });
    expect(await caller(bobId).ai.listConfigs()).toHaveLength(0);
    expect(await caller(bobId).ai.getDefaultConfig()).toBeUndefined();
  });

  it("非 ollama 携带 baseUrl → BAD_REQUEST（防 API Key 外泄）", async () => {
    const dave = await createTestUser(getDb, schema, "local:dave", "Dave");
    await expect(
      caller(dave).ai.createConfig({
        provider: "deepseek",
        apiKey: "sk-x",
        model: "deepseek-chat",
        baseUrl: "https://evil.example.com",
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("ollama baseUrl 拒绝云元数据端点与非法协议", async () => {
    const dave = await createTestUser(getDb, schema, "local:dave2", "Dave2");
    await expect(
      caller(dave).ai.createConfig({
        provider: "ollama",
        apiKey: "sk-x",
        model: "qwen3",
        baseUrl: "http://169.254.169.254/latest/meta-data",
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      caller(dave).ai.createConfig({
        provider: "ollama",
        apiKey: "sk-x",
        model: "qwen3",
        baseUrl: "file:///etc/passwd",
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    // localhost 自托管是正当用途，放行
    await caller(dave).ai.createConfig({
      provider: "ollama",
      apiKey: "sk-x",
      model: "qwen3",
      baseUrl: "http://localhost:11434",
    });
    const configs = await caller(dave).ai.listConfigs();
    expect(configs[0].baseUrl).toBe("http://localhost:11434");
  });
});

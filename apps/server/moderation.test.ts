/**
 * 内容审核测试 —— 词表判定、写路径接入点、留痕
 */
import { describe, expect, it, beforeAll } from "vitest";
import { desc } from "drizzle-orm";
import { setupTestDb, createTestUser } from "./test-utils";

const { getDb, schema } = await setupTestDb();
const { matchBlockWords } = await import("./moderation/wordlist");
const { checkContent } = await import("./moderation");
const debate = await import("./queries/debate");
const agents = await import("./queries/agents");
const { registerLocal } = await import("./auth/local-auth");

const { moderationLogs } = schema;

let userId: number;

async function latestLog() {
  const rows = await getDb()
    .select()
    .from(moderationLogs)
    .orderBy(desc(moderationLogs.id))
    .limit(1);
  return rows[0];
}

beforeAll(async () => {
  userId = await createTestUser(getDb, schema, "local:mod", "审核员");
});

describe("词表判定", () => {
  it("命中违禁词", () => {
    expect(matchBlockWords("专业代开发票，加微信")).toContain("代开发票");
  });

  it("大小写不敏感", () => {
    expect(matchBlockWords("ABC")).toHaveLength(0);
  });

  it("议题性词汇不误伤（辩题 regression guard）", () => {
    // 「赌博合法化」是合法辩题，绝不可入 block 词表
    expect(matchBlockWords("赌博合法化是否有利于社会")).toHaveLength(0);
  });
});

describe("写路径接入点", () => {
  it("干净话题通过审核并留 pass 痕", async () => {
    await debate.createTopic({
      title: "安乐死应该合法化吗",
      context: "伦理学经典辩题",
      category: "ethics",
      authorId: userId,
    });
    const log = await latestLog();
    expect(log.targetType).toBe("topic");
    expect(log.verdict).toBe("pass");
  });

  it("违禁话题被拒写并留 block 痕", async () => {
    await expect(
      debate.createTopic({
        title: "代开发票服务",
        category: "general",
        authorId: userId,
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    const log = await latestLog();
    expect(log.verdict).toBe("block");
    expect(log.provider).toBe("builtin-wordlist");

    // 未写入话题
    const list = await debate.listTopics();
    expect(list.items.find(t => t.title.includes("代开发票"))).toBeUndefined();
  });

  it("违禁发言被拒", async () => {
    const topic = await debate.createTopic({
      title: "正常话题一则",
      category: "general",
      authorId: userId,
    });
    await expect(
      debate.postArgument({
        topicId: topic.id,
        side: "thesis",
        body: "需要办证刻章请联系",
        authorId: userId,
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("AI 发言与 UGC 同标准过审", async () => {
    await agents.createAgent({
      ownerId: userId,
      name: "辩手甲",
      modelProvider: "deepseek",
      model: "deepseek-chat",
    });
    const [agent] = await agents.listAgents(userId);
    const topic = await debate.createTopic({
      title: "AI 审核场",
      category: "general",
      authorId: userId,
    });
    await expect(
      agents.saveAgentArgument({
        topicId: topic.id,
        side: "thesis",
        body: "赌场开户一条龙",
        authorId: userId,
        agentId: agent.id,
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    const log = await latestLog();
    expect(log.targetType).toBe("agent_argument");
    expect(log.verdict).toBe("block");
  });

  it("注册用户名过审并留痕", async () => {
    await registerLocal("cleanuser", "password123");
    const log = await latestLog();
    expect(log.targetType).toBe("username");
    expect(log.verdict).toBe("pass");
  });
});

describe("checkContent 直接调用", () => {
  it("返回判定详情", async () => {
    const verdict = await checkContent("出售个人信息", "argument");
    expect(verdict.pass).toBe(false);
    if (!verdict.pass) expect(verdict.labels).toContain("出售个人信息");
  });
});

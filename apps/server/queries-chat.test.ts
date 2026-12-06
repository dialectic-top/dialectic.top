/**
 * Chat 查询层测试 —— 会话 CRUD、消息分页、级联删除
 */
import { describe, expect, it, beforeAll } from "vitest";
import { setupTestDb, createTestUser } from "./test-utils";

const { getDb, schema } = await setupTestDb();
const chat = await import("./queries/chat");

let userId: number;
let sessionId: number;

beforeAll(async () => {
  userId = await createTestUser(getDb, schema, "local:chatter", "聊天员");
});

describe("会话", () => {
  it("创建并列出会话", async () => {
    await chat.createSession(userId, { title: "第一场" });
    const list = await chat.listSessions(userId);
    expect(list).toHaveLength(1);
    expect(list[0].session.title).toBe("第一场");
    expect(list[0].agent).toBeNull();
    sessionId = list[0].session.id;
  });

  it("getSession 校验归属", async () => {
    expect(await chat.getSession(sessionId, userId)).toBeDefined();
    expect(await chat.getSession(sessionId, userId + 1000)).toBeUndefined();
  });

  it("消息正序返回，游标分页向回翻", async () => {
    for (let i = 1; i <= 5; i++) {
      await chat.saveMessage({
        sessionId,
        role: i % 2 ? "user" : "assistant",
        content: `msg-${i}`,
      });
    }

    const page1 = await chat.getMessages({ sessionId, limit: 2 });
    expect(page1.items.map(m => m.content)).toEqual(["msg-4", "msg-5"]);
    expect(page1.nextCursor).toBeDefined();

    const page2 = await chat.getMessages({
      sessionId,
      limit: 10,
      cursor: page1.nextCursor,
    });
    expect(page2.items.map(m => m.content)).toEqual([
      "msg-1",
      "msg-2",
      "msg-3",
    ]);
  });

  it("删除会话级联删除消息（外键 cascade）", async () => {
    await chat.deleteSession(sessionId, userId);
    expect(await chat.listSessions(userId)).toHaveLength(0);
    const leftover = await getDb().select().from(schema.chatMessages);
    expect(leftover).toHaveLength(0);
  });
});

/**
 * 用户制裁（禁言/封禁）与议题锁定测试 ——
 * 禁言禁止发帖但可登录；封禁在会话层直接拒绝；锁帖阻断人类与 AI 发言写入；
 * 全部动作落审计。
 */
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { User } from "@dialectic/db/schema";
import { Session } from "@dialectic/contracts/constants";
import { setupTestDb, createTestUser } from "./test-utils";

const { getDb, schema } = await setupTestDb();
const { appRouter } = await import("./router");
const { authenticateRequest, signSessionToken } =
  await import("./auth/session");
const debate = await import("./queries/debate");
const agentsQ = await import("./queries/agents");
const adminQ = await import("./queries/admin");

// owner 即时提权测试依赖（env getter 运行时读取，import 后设置即可）
process.env.OWNER_UNION_ID = "local:s-owner";

function caller(userId: number, role = "user") {
  return appRouter.createCaller({
    req: new Request("http://localhost/api/trpc"),
    resHeaders: new Headers(),
    user: { id: userId, unionId: `local:u${userId}`, role } as User,
  });
}

/** caller 的 user 直接注入、不查库——制裁状态变化要用最新行重新构造 */
async function freshCaller(userId: number) {
  const u = await getDb()
    .select()
    .from(schema.users)
    .where(eq(schema.users.id, userId))
    .limit(1)
    .then(r => r[0]);
  return appRouter.createCaller({
    req: new Request("http://localhost/api/trpc"),
    resHeaders: new Headers(),
    user: u,
  });
}

async function makeAdmin(unionId: string, name: string) {
  const id = await createTestUser(getDb, schema, unionId, name);
  await getDb()
    .update(schema.users)
    .set({ role: "admin" })
    .where(eq(schema.users.id, id));
  return id;
}

async function makeTopic(authorId: number, title = "制裁测试议题") {
  return (await debate.createTopic({ title, category: "general", authorId }))
    .id;
}

describe("用户制裁", () => {
  it("禁言：发帖类过程被拒，非发帖过程不受影响；解禁恢复", async () => {
    const adminId = await makeAdmin("local:s-admin1", "站长一");
    const userId = await createTestUser(
      getDb,
      schema,
      "local:s-user1",
      "路人一"
    );
    const topicId = await makeTopic(adminId);

    await caller(adminId, "admin").admin.setUserMuted({
      targetUserId: userId,
      muted: true,
    });

    const muted = await freshCaller(userId);
    await expect(
      muted.debate.postArgument({
        topicId,
        side: "thesis",
        body: "禁言后的发言",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      muted.debate.createTopic({ title: "禁言后的议题", category: "general" })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    // 非发帖过程（背书/查询）不受禁言影响
    await expect(muted.debate.stats()).resolves.toBeTruthy();

    await caller(adminId, "admin").admin.setUserMuted({
      targetUserId: userId,
      muted: false,
    });
    const restored = await freshCaller(userId);
    await expect(
      restored.debate.postArgument({
        topicId,
        side: "thesis",
        body: "解禁后的发言",
      })
    ).resolves.toBeTruthy();
  });

  it("封禁：会话层直接拒绝，已有 JWT 立即失效；解封恢复", async () => {
    const adminId = await makeAdmin("local:s-admin2", "站长二");
    const userId = await createTestUser(
      getDb,
      schema,
      "local:s-user2",
      "路人二"
    );

    const token = await signSessionToken({
      unionId: "local:s-user2",
      clientId: "test",
    });
    const headers = new Headers({
      cookie: `${Session.cookieName}=${token}`,
    });
    // 封禁前可正常认证
    await expect(authenticateRequest(headers)).resolves.toMatchObject({
      id: userId,
    });

    await caller(adminId, "admin").admin.setUserBanned({
      targetUserId: userId,
      banned: true,
    });
    await expect(authenticateRequest(headers)).rejects.toThrow();

    await caller(adminId, "admin").admin.setUserBanned({
      targetUserId: userId,
      banned: false,
    });
    await expect(authenticateRequest(headers)).resolves.toMatchObject({
      id: userId,
    });
  });

  it("约束：不能制裁自己；普通用户无制裁能力", async () => {
    const adminId = await makeAdmin("local:s-admin3", "站长三");
    const userId = await createTestUser(
      getDb,
      schema,
      "local:s-user3",
      "路人三"
    );

    await expect(
      caller(adminId, "admin").admin.setUserMuted({
        targetUserId: adminId,
        muted: true,
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    await expect(
      caller(userId).admin.setUserMuted({ targetUserId: adminId, muted: true })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      caller(userId).admin.setUserBanned({
        targetUserId: adminId,
        banned: true,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("owner 即时提权", () => {
  it("既有会话无需重新登录：请求时匹配 OWNER_UNION_ID 即提为 admin 并落库", async () => {
    const ownerId = await createTestUser(
      getDb,
      schema,
      "local:s-owner",
      "站长"
    );
    const token = await signSessionToken({
      unionId: "local:s-owner",
      clientId: "test",
    });
    const headers = new Headers({
      cookie: `${Session.cookieName}=${token}`,
    });

    const user = await authenticateRequest(headers);
    expect(user.id).toBe(ownerId);
    expect(user.role).toBe("admin");

    const row = await getDb()
      .select({ role: schema.users.role })
      .from(schema.users)
      .where(eq(schema.users.id, ownerId))
      .limit(1)
      .then(r => r[0]);
    expect(row.role).toBe("admin");
  });
});

describe("议题锁定", () => {
  it("锁定后人类与 AI 发言均被拒，解锁恢复，全程落审计", async () => {
    const modId = await createTestUser(getDb, schema, "local:s-mod", "协管");
    await getDb()
      .update(schema.users)
      .set({ role: "moderator" })
      .where(eq(schema.users.id, modId));
    const userId = await createTestUser(
      getDb,
      schema,
      "local:s-user4",
      "路人四"
    );
    const topicId = await makeTopic(userId, "待锁定议题");

    // 普通用户无锁帖能力
    await expect(
      caller(userId).admin.setTopicLocked({ topicId, locked: true })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // 协管锁帖
    await caller(modId, "moderator").admin.setTopicLocked({
      topicId,
      locked: true,
    });

    await expect(
      caller(userId).debate.postArgument({
        topicId,
        side: "thesis",
        body: "锁定后的发言",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN", message: "Topic is locked" });
    await expect(
      agentsQ.saveAgentArgument({
        topicId,
        side: "thesis",
        body: "锁定后的 AI 发言",
        authorId: userId,
        agentId: 0,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // 解锁后恢复
    await caller(modId, "moderator").admin.setTopicLocked({
      topicId,
      locked: false,
    });
    await expect(
      caller(userId).debate.postArgument({
        topicId,
        side: "thesis",
        body: "解锁后的发言",
      })
    ).resolves.toBeTruthy();

    // 审计留痕：锁/解各一条
    const logs = await adminQ.listAuditLogs({ limit: 50 });
    const lockLogs = logs.items.filter(
      l => l.action === "topics.lock" && l.targetId === topicId
    );
    expect(lockLogs).toHaveLength(2);
    expect(lockLogs.map(l => l.actorId)).toContain(modId);
  });
});

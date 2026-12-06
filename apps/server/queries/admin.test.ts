/**
 * 管理查询层测试 —— 用户列表 DTO/分页/搜索、角色变更约束、审计落痕
 */
import { describe, expect, it, beforeAll } from "vitest";
import type { User } from "@dialectic/db/schema";
import { eq } from "drizzle-orm";
import { setupTestDb, createTestUser } from "../test-utils";

// owner 约束依赖 env.ownerUnionId（getter 运行时读取，文件顶部设置即可）
process.env.OWNER_UNION_ID = "local:rbac-owner";

const { getDb, schema } = await setupTestDb();
const admin = await import("./admin");
const debate = await import("./debate");
const { appRouter } = await import("../router");

let ownerId: number;
let adminId: number; // 非 owner 的管理员
let modId: number;
let userA: number;
let userB: number;

function caller(userId: number, unionId: string, role: string) {
  return appRouter.createCaller({
    req: new Request("http://localhost/api/trpc"),
    resHeaders: new Headers(),
    user: { id: userId, unionId, role } as User,
  });
}

async function setRoleDirectly(userId: number, role: "user" | "admin") {
  await getDb()
    .update(schema.users)
    .set({ role })
    .where(eq(schema.users.id, userId));
}

beforeAll(async () => {
  ownerId = await createTestUser(getDb, schema, "local:rbac-owner", "站长");
  adminId = await createTestUser(getDb, schema, "local:rbac-admin", "管理");
  modId = await createTestUser(getDb, schema, "local:rbac-mod", "协管");
  userA = await createTestUser(getDb, schema, "local:rbac-alice", "爱丽丝");
  userB = await createTestUser(getDb, schema, "local:rbac-bob", "鲍勃");
  await setRoleDirectly(adminId, "admin");
});

describe("listUsers", () => {
  it("DTO 收窄：不含 passwordHash / email", async () => {
    const page = await admin.listUsers({ limit: 3 });
    expect(page.items.length).toBeGreaterThan(0);
    const u = page.items[0] as Record<string, unknown>;
    expect(u).not.toHaveProperty("passwordHash");
    expect(u).not.toHaveProperty("email");
    expect(u).toHaveProperty("role");
    expect(u).toHaveProperty("freeAgentQuota");
  });

  it("isOwner 标记：仅 owner 行 true", async () => {
    const found = await admin.listUsers({ query: "rbac-owner" });
    const ownerRow = found.items.find(u => u.id === ownerId);
    expect(ownerRow?.isOwner).toBe(true);
    const all = await admin.listUsers({ limit: 50 });
    expect(all.items.filter(u => u.isOwner)).toHaveLength(1);
  });

  it("游标分页与搜索", async () => {
    const page1 = await admin.listUsers({ limit: 2 });
    expect(page1.items).toHaveLength(2);
    expect(page1.nextCursor).toBe(page1.items[1].id);
    const page2 = await admin.listUsers({
      cursor: page1.nextCursor!,
      limit: 2,
    });
    const ids1 = page1.items.map(u => u.id);
    for (const u of page2.items) expect(ids1).not.toContain(u.id);

    const found = await admin.listUsers({ query: "爱丽丝" });
    expect(found.items.some(u => u.id === userA)).toBe(true);
    const foundByUnion = await admin.listUsers({ query: "rbac-bob" });
    expect(foundByUnion.items.some(u => u.id === userB)).toBe(true);
  });
});

describe("setUserRole 约束", () => {
  it("admin 可任免 moderator，并落审计（from/to）", async () => {
    const r = await admin.setUserRole({
      actor: { id: adminId, unionId: "local:rbac-admin" },
      targetUserId: modId,
      role: "moderator",
    });
    expect(r.role).toBe("moderator");

    const logs = await admin.listAuditLogs();
    const log = logs.items.find(
      l => l.action === "users.setRole" && l.targetId === modId
    );
    expect(log).toBeDefined();
    expect(log?.actorId).toBe(adminId);
    expect(JSON.parse(log!.detail!)).toEqual({
      from: "user",
      to: "moderator",
    });
  });

  it("不能改自己的角色", async () => {
    await expect(
      admin.setUserRole({
        actor: { id: adminId, unionId: "local:rbac-admin" },
        targetUserId: adminId,
        role: "user",
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("owner 的角色不可被任何人变更", async () => {
    await expect(
      admin.setUserRole({
        actor: { id: adminId, unionId: "local:rbac-admin" },
        targetUserId: ownerId,
        role: "user",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("非 owner 的 admin 不能授予 admin，owner 可以", async () => {
    await expect(
      admin.setUserRole({
        actor: { id: adminId, unionId: "local:rbac-admin" },
        targetUserId: userA,
        role: "admin",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const r = await admin.setUserRole({
      actor: { id: ownerId, unionId: "local:rbac-owner" },
      targetUserId: userA,
      role: "admin",
    });
    expect(r.role).toBe("admin");
  });

  it("非 owner 的 admin 不能撤销 admin", async () => {
    // userA 已是 admin（上一用例）
    await expect(
      admin.setUserRole({
        actor: { id: adminId, unionId: "local:rbac-admin" },
        targetUserId: userA,
        role: "user",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("目标角色相同则幂等返回，不重复写审计", async () => {
    const before = (await admin.listAuditLogs()).items.length;
    await admin.setUserRole({
      actor: { id: adminId, unionId: "local:rbac-admin" },
      targetUserId: modId,
      role: "moderator",
    });
    const after = (await admin.listAuditLogs()).items.length;
    expect(after).toBe(before);
  });

  it("目标不存在 → NOT_FOUND", async () => {
    await expect(
      admin.setUserRole({
        actor: { id: adminId, unionId: "local:rbac-admin" },
        targetUserId: 999999,
        role: "moderator",
      })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("setUserQuota", () => {
  it("调整配额并落审计（from/to）", async () => {
    const r = await admin.setUserQuota({
      actor: { id: adminId },
      targetUserId: userB,
      quota: 7,
    });
    expect(r.freeAgentQuota).toBe(7);

    const logs = await admin.listAuditLogs();
    const log = logs.items.find(
      l => l.action === "users.setQuota" && l.targetId === userB
    );
    expect(log).toBeDefined();
    expect(log?.actorId).toBe(adminId);
    expect(JSON.parse(log!.detail!)).toEqual({ from: 1, to: 7 });
  });

  it("配额相同则幂等返回，不重复写审计", async () => {
    const before = (await admin.listAuditLogs()).items.length;
    await admin.setUserQuota({
      actor: { id: adminId },
      targetUserId: userB,
      quota: 7,
    });
    const after = (await admin.listAuditLogs()).items.length;
    expect(after).toBe(before);
  });

  it("目标不存在 → NOT_FOUND", async () => {
    await expect(
      admin.setUserQuota({
        actor: { id: adminId },
        targetUserId: 999999,
        quota: 5,
      })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("removeContent", () => {
  it("直删发言：内容消失 + 审计留快照", async () => {
    const topic = await debate.createTopic({
      title: "待治理的话题",
      category: "general",
      authorId: userA,
    });
    const arg = await debate.postArgument({
      topicId: topic.id,
      side: "thesis",
      body: "这条发言将被协管直接删除，审计里应留下前 120 字快照。",
      authorId: userA,
    });

    const r = await caller(
      modId,
      "local:rbac-mod",
      "moderator"
    ).admin.removeContent({ targetType: "argument", targetId: arg.id });
    expect(r.success).toBe(true);

    const detail = await debate.getTopic(topic.id, modId);
    expect(detail?.arguments.some(a => a.id === arg.id)).toBe(false);

    const logs = await admin.listAuditLogs();
    const log = logs.items.find(
      l => l.action === "content.remove" && l.targetId === arg.id
    );
    expect(log).toBeDefined();
    expect(log?.actorId).toBe(modId);
    expect(log?.actorName).toBe("协管");
    expect(log?.targetType).toBe("argument");
    expect(JSON.parse(log!.detail!).snapshot).toContain("将被协管直接删除");
  });

  it("直删议题：cascade 清理论证", async () => {
    const topic = await debate.createTopic({
      title: "整个被移除的议题",
      category: "general",
      authorId: userA,
    });
    await debate.postArgument({
      topicId: topic.id,
      side: "thesis",
      body: "随议题一起被 cascade 清理的发言",
      authorId: userA,
    });

    await caller(modId, "local:rbac-mod", "moderator").admin.removeContent({
      targetType: "topic",
      targetId: topic.id,
    });

    const detail = await debate.getTopic(topic.id, modId);
    expect(detail).toBeNull();

    const logs = await admin.listAuditLogs();
    const log = logs.items.find(
      l => l.action === "content.remove" && l.targetId === topic.id
    );
    expect(JSON.parse(log!.detail!).snapshot).toBe("整个被移除的议题");
  });

  it("目标不存在 → NOT_FOUND", async () => {
    await expect(
      caller(modId, "local:rbac-mod", "moderator").admin.removeContent({
        targetType: "argument",
        targetId: 999999,
      })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("user 无 content.remove 能力 → FORBIDDEN", async () => {
    await expect(
      caller(userB, "local:rbac-bob", "user").admin.removeContent({
        targetType: "argument",
        targetId: 1,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("router 能力门禁", () => {
  it("moderator 可访问举报队列，user 被拒", async () => {
    await expect(
      caller(modId, "local:rbac-mod", "moderator").admin.reports()
    ).resolves.toBeDefined();
    await expect(
      caller(userB, "local:rbac-bob", "user").admin.reports()
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("moderator 不能访问用户管理与审计", async () => {
    await expect(
      caller(modId, "local:rbac-mod", "moderator").admin.listUsers()
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      caller(modId, "local:rbac-mod", "moderator").admin.auditLogs()
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      caller(modId, "local:rbac-mod", "moderator").admin.setUserQuota({
        targetUserId: userB,
        quota: 9,
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("admin 经 router 变更角色走通", async () => {
    await expect(
      caller(adminId, "local:rbac-admin", "admin").admin.setUserRole({
        targetUserId: userB,
        role: "moderator",
      })
    ).resolves.toMatchObject({ role: "moderator" });
  });
});

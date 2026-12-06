/**
 * Space Router S1 测试（docs/space-model-design.md）——
 * 创建（公开/密码）、门面 DTO、密码门准入、内容面访问控制、
 * 空间角色任免与设置门禁。
 */
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import type { User } from "@dialectic/db/schema";
import { setupTestDb, createTestUser } from "./test-utils";

const { getDb, schema } = await setupTestDb();
const { appRouter } = await import("./router");

function caller(userId: number, role = "user") {
  return appRouter.createCaller({
    req: new Request("http://localhost/api/trpc"),
    resHeaders: new Headers(),
    user: { id: userId, unionId: `local:u${userId}`, role } as User,
  });
}

const anon = appRouter.createCaller({
  req: new Request("http://localhost/api/trpc"),
  resHeaders: new Headers(),
});

async function makeUser(tag: string) {
  return createTestUser(getDb, schema, `local:${tag}`, tag);
}

async function makeModerator(tag: string) {
  const id = await makeUser(tag);
  await getDb()
    .update(schema.users)
    .set({ role: "moderator" })
    .where(eq(schema.users.id, id));
  return id;
}

describe("space.create / list / get", () => {
  it("创建公开空间：owner 自动入行，list 可见", async () => {
    const ownerId = await makeUser("spc-owner1");
    const space = await caller(ownerId).space.create({
      slug: "open-space",
      name: "公开空间",
    });
    expect(space.visibility).toBe("public");

    const listed = await anon.space.list();
    expect(listed.map(s => s.slug)).toContain("open-space");
    // DTO 不含密码哈希字段
    expect(listed.find(s => s.slug === "open-space")).not.toHaveProperty(
      "accessPasswordHash"
    );

    const facade = await anon.space.get({ slug: "open-space" });
    expect(facade.hasAccess).toBe(true);
  });

  it("保留字与非法 slug 被拒", async () => {
    const ownerId = await makeUser("spc-owner2");
    await expect(
      caller(ownerId).space.create({ slug: "admin", name: "保留字" })
    ).rejects.toThrow();
    await expect(
      caller(ownerId).space.create({ slug: "Bad Slug", name: "非法" })
    ).rejects.toThrow();
  });

  it("密码空间：非成员只拿到门禁 DTO", async () => {
    const ownerId = await makeUser("spc-owner3");
    await caller(ownerId).space.create({
      slug: "secret-space",
      name: "秘密空间",
      password: "door-1234",
    });

    const stranger = await anon.space.get({ slug: "secret-space" });
    expect(stranger.hasAccess).toBe(false);
    expect(stranger).not.toHaveProperty("description");

    const facade = await caller(ownerId).space.get({ slug: "secret-space" });
    expect(facade.hasAccess).toBe(true);
    if (facade.hasAccess) expect(facade.viewerRole).toBe("owner");
  });
});

describe("密码门准入与内容面", () => {
  it("join：错密码拒，对密码入行；议题列表与详情随之开闸", async () => {
    const ownerId = await makeUser("spc-owner4");
    const guestId = await makeUser("spc-guest4");
    await caller(ownerId).space.create({
      slug: "gated-space",
      name: "门禁空间",
      password: "door-1234",
    });
    const { id: topicId } = await caller(ownerId).debate.createTopic({
      title: "门禁空间议题",
      category: "general",
      spaceId: await anon.space.list().then(() =>
        getDb()
          .select({ id: schema.spaces.id })
          .from(schema.spaces)
          .where(eq(schema.spaces.slug, "gated-space"))
          .limit(1)
          .then(r => Number(r[0].id))
      ),
    });

    // 非成员：议题列表与详情都 404
    await expect(
      caller(guestId).space.topics({ slug: "gated-space" })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(anon.debate.get({ id: topicId })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });

    // 错密码
    await expect(
      caller(guestId).space.join({ slug: "gated-space", password: "wrong" })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // 对密码 → 准入，之后内容面全开
    await caller(guestId).space.join({
      slug: "gated-space",
      password: "door-1234",
    });
    const topics = await caller(guestId).space.topics({ slug: "gated-space" });
    expect(topics.items.map(t => t.id)).toContain(topicId);
    const detail = await caller(guestId).debate.get({ id: topicId });
    expect(detail?.title).toBe("门禁空间议题");
    expect(detail?.spaceSlug).toBe("gated-space");
  });

  it("非成员不能向密码空间发题；全局协管可进入任何空间", async () => {
    const ownerId = await makeUser("spc-owner5");
    const guestId = await makeUser("spc-guest5");
    const modId = await makeModerator("spc-mod5");
    const space = await caller(ownerId).space.create({
      slug: "gated-two",
      name: "门禁二",
      password: "door-1234",
    });

    await expect(
      caller(guestId).debate.createTopic({
        title: "越权发题",
        category: "general",
        spaceId: space.id,
      })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });

    // 全局 moderator 无 member 行也可访问（治理需要）
    const topics = await caller(modId, "moderator").space.topics({
      slug: "gated-two",
    });
    expect(topics.items).toEqual([]);
  });
});

describe("空间角色与设置", () => {
  it("owner 任免 moderator；owner 行与自身不可改；非 manage 无权", async () => {
    const ownerId = await makeUser("spc-owner6");
    const memberId = await makeUser("spc-member6");
    const outsiderId = await makeUser("spc-outsider6");
    await caller(ownerId).space.create({
      slug: "managed-space",
      name: "管理空间",
      password: "door-1234",
    });
    await caller(memberId).space.join({
      slug: "managed-space",
      password: "door-1234",
    });

    // 非 manage 无权任免/看成员
    await expect(
      caller(memberId).space.setMemberRole({
        slug: "managed-space",
        targetUserId: ownerId,
        role: "member",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      caller(outsiderId).space.members({ slug: "managed-space" })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    // owner 行不可改（即使 owner 自己操作他人为 owner 也不行——不设 owner）
    await expect(
      caller(ownerId).space.setMemberRole({
        slug: "managed-space",
        targetUserId: ownerId,
        role: "member",
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });

    // 正常任免 member → moderator
    await caller(ownerId).space.setMemberRole({
      slug: "managed-space",
      targetUserId: memberId,
      role: "moderator",
    });
    const members = await caller(ownerId).space.members({
      slug: "managed-space",
    });
    expect(members.find(m => m.userId === memberId)?.role).toBe("moderator");
  });

  it("update：owner 可改名称与移除密码门（转公开）", async () => {
    const ownerId = await makeUser("spc-owner7");
    await caller(ownerId).space.create({
      slug: "mutable-space",
      name: "可变空间",
      password: "door-1234",
    });

    await caller(ownerId).space.update({
      slug: "mutable-space",
      name: "改名了",
      password: null,
    });
    const facade = await anon.space.get({ slug: "mutable-space" });
    expect(facade.hasAccess).toBe(true);
    if (facade.hasAccess) {
      expect(facade.name).toBe("改名了");
      expect(facade.visibility).toBe("public");
    }
  });
});

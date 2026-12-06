/**
 * 空间模型 S0 测试（docs/space-model-design.md）——
 * 迁移回填默认空间；listTopics 按空间过滤；密码空间不进聚合视图。
 */
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { setupTestDb, createTestUser } from "./test-utils";

const { getDb, schema } = await setupTestDb();
const debate = await import("./queries/debate");
const feed = await import("./queries/feed");

async function makeSpace(slug: string, visibility: "public" | "password") {
  const [row] = await getDb()
    .insert(schema.spaces)
    .values({ slug, name: slug, visibility })
    .returning({ id: schema.spaces.id });
  return Number(row.id);
}

async function makeTopic(authorId: number, title: string, spaceId?: number) {
  const [row] = await getDb()
    .insert(schema.topics)
    .values({
      title,
      category: "general",
      authorId,
      ...(spaceId !== undefined ? { spaceId } : {}),
    })
    .returning({ id: schema.topics.id, spaceId: schema.topics.spaceId });
  return row;
}

describe("空间模型 S0", () => {
  it("迁移回填：默认空间「广场」存在，议题默认落入", async () => {
    const agora = await getDb()
      .select()
      .from(schema.spaces)
      .where(eq(schema.spaces.id, 1))
      .limit(1)
      .then(r => r.at(0));
    expect(agora?.slug).toBe("agora");
    expect(agora?.visibility).toBe("public");
    expect(agora?.ownerId).toBeNull();

    const userId = await createTestUser(getDb, schema, "local:sp1", "空间一");
    const t = await makeTopic(userId, "默认空间议题");
    expect(Number(t.spaceId)).toBe(1);
  });

  it("listTopics：按 spaceId 过滤只返回该空间议题", async () => {
    const userId = await createTestUser(getDb, schema, "local:sp2", "空间二");
    const spaceB = await makeSpace("space-b", "public");
    await makeTopic(userId, "广场里的议题"); // space 1
    const inB = await makeTopic(userId, "B 空间议题", spaceB);

    const all = await debate.listTopics({});
    expect(all.items.length).toBeGreaterThanOrEqual(2);

    const onlyB = await debate.listTopics({ spaceId: spaceB });
    expect(onlyB.items.map(i => i.id)).toEqual([Number(inB.id)]);
  });

  it("密码空间不进聚合视图，按 spaceId 直达可见", async () => {
    const userId = await createTestUser(getDb, schema, "local:sp3", "空间三");
    const secret = await makeSpace("secret-space", "password");
    const hidden = await makeTopic(userId, "密码空间议题", secret);
    const hiddenId = Number(hidden.id);

    // 聚合视图（listTopics / feed 热榜 / feed 最新）均不可见
    const all = await debate.listTopics({});
    expect(all.items.map(i => i.id)).not.toContain(hiddenId);

    const latest = await feed.getLatestTopics({ limit: 50 });
    expect(latest.items.map(i => i.id)).not.toContain(hiddenId);

    const byCat = await feed.getTopicsByCategory({
      category: "general",
      limit: 50,
    });
    expect(byCat.items.map(i => i.id)).not.toContain(hiddenId);

    // 按 spaceId 直达仍返回（准入校验是 S1 路由层的事）
    const direct = await debate.listTopics({ spaceId: secret });
    expect(direct.items.map(i => i.id)).toContain(hiddenId);
  });
});

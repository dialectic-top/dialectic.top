/**
 * 辩论查询层测试（真实 PGlite + 迁移）
 */
import { describe, expect, it, beforeAll } from "vitest";
import { setupTestDb, createTestUser } from "./test-utils";

const { getDb, schema } = await setupTestDb();
const debate = await import("./queries/debate");

let authorId: number;
let topicId: number;

beforeAll(async () => {
  authorId = await createTestUser(getDb, schema, "local:author", "作者");
});

describe("话题与论证", () => {
  it("createTopic 建仓并能在列表中出现", async () => {
    const created = await debate.createTopic({
      title: "测试话题",
      context: "上下文",
      category: "tech",
      authorId,
    });
    topicId = created.id;

    const list = await debate.listTopics();
    const item = list.items.find(t => t.id === topicId);
    expect(item).toBeDefined();
    expect(item?.authorName).toBe("作者");
    expect(item?.argumentCount).toBe(0);
    expect(item?.endorsementCount).toBe(0);
  });

  it("postArgument 按方计数", async () => {
    await debate.postArgument({
      topicId,
      side: "thesis",
      body: "正方一",
      authorId,
    });
    await debate.postArgument({
      topicId,
      side: "thesis",
      body: "正方二",
      authorId,
    });
    await debate.postArgument({
      topicId,
      side: "antithesis",
      body: "反方",
      authorId,
    });

    const list = await debate.listTopics();
    const item = list.items.find(t => t.id === topicId);
    expect(item?.thesisCount).toBe(2);
    expect(item?.antithesisCount).toBe(1);
    expect(item?.synthesisCount).toBe(0);
    expect(item?.argumentCount).toBe(3);
  });

  it("getTopic 返回论证与作者信息，匿名访问无背书标记", async () => {
    const detail = await debate.getTopic(topicId, null);
    expect(detail?.title).toBe("测试话题");
    expect(detail?.arguments).toHaveLength(3);
    expect(detail?.arguments[0].isAgent).toBe(false);
    expect(detail?.arguments[0].viewerEndorsed).toBe(false);
  });

  it("getTopic 不存在的话题返回 null", async () => {
    expect(await debate.getTopic(999999, null)).toBeNull();
  });

  it("toggleEndorsement 幂等切换且计数正确", async () => {
    const detail = await debate.getTopic(topicId, null);
    const argId = detail!.arguments[0].id;

    const on = await debate.toggleEndorsement(argId, authorId);
    expect(on.endorsed).toBe(true);

    const asViewer = await debate.getTopic(topicId, authorId);
    const arg = asViewer!.arguments.find(a => a.id === argId)!;
    expect(arg.endorsementCount).toBe(1);
    expect(arg.viewerEndorsed).toBe(true);

    const off = await debate.toggleEndorsement(argId, authorId);
    expect(off.endorsed).toBe(false);
  });

  it("getStats 汇总三张表", async () => {
    const stats = await debate.getStats();
    expect(stats.topics).toBe(1);
    expect(stats.arguments).toBe(3);
    expect(stats.endorsements).toBe(0);
  });

  it("外键：不能给不存在的话题发论证", async () => {
    await expect(
      getDb()
        .insert(schema.debateArguments)
        .values({ topicId: 999999, side: "thesis", body: "x", authorId })
    ).rejects.toThrow();
  });

  it("游标分页：limit+1 探测 hasMore，逐页不重不漏", async () => {
    // 已有 1 个话题，再建 3 个，共 4 个（id 倒序）
    for (const title of ["分页乙", "分页丙", "分页丁"]) {
      await debate.createTopic({ title, category: "general", authorId });
    }

    const page1 = await debate.listTopics({ limit: 2 });
    expect(page1.items).toHaveLength(2);
    expect(page1.nextCursor).toBe(page1.items[1].id);

    const page2 = await debate.listTopics({
      cursor: page1.nextCursor!,
      limit: 2,
    });
    expect(page2.items).toHaveLength(2);
    expect(page2.nextCursor).toBeNull();

    // 两页合起来不重不漏，且按 id 倒序
    const ids = [...page1.items, ...page2.items].map(t => t.id);
    expect(new Set(ids).size).toBe(4);
    expect(ids).toEqual([...ids].sort((a, b) => b - a));

    // 计数聚合只算本页，但数字仍是该话题的全量
    const withArgs = page2.items.find(t => t.id === topicId);
    expect(withArgs?.argumentCount).toBe(3);
  });
});

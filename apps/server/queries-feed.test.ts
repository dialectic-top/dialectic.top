/**
 * Feed 查询层测试 —— 覆盖热榜（PG 时间函数回归）、最新流、分类筛选与游标分页
 */
import { describe, expect, it, beforeAll } from "vitest";
import { setupTestDb, createTestUser } from "./test-utils";

const { getDb, schema } = await setupTestDb();
const feed = await import("./queries/feed");
const debate = await import("./queries/debate");

let authorId: number;
let hotTopicId: number;
let coldTopicId: number;

beforeAll(async () => {
  authorId = await createTestUser(getDb, schema, "local:feeder", " feed ");
  // 热话题：2 条论证 + 1 个背书；冷话题：空
  hotTopicId = (
    await debate.createTopic({ title: "热", category: "tech", authorId })
  ).id;
  coldTopicId = (
    await debate.createTopic({ title: "冷", category: "art", authorId })
  ).id;
  const a1 = await debate.postArgument({
    topicId: hotTopicId,
    side: "thesis",
    body: "a1",
    authorId,
  });
  await debate.postArgument({
    topicId: hotTopicId,
    side: "antithesis",
    body: "a2",
    authorId,
  });
  await debate.toggleEndorsement(a1.id, authorId);
});

describe("热榜", () => {
  it("getHotTopics 在 PG 方言下可执行且按热度排序", async () => {
    const rows = await feed.getHotTopics({ timeWindow: "24h", limit: 10 });
    expect(rows).toHaveLength(2);
    expect(rows[0].id).toBe(hotTopicId);
    expect(rows[0].argCount).toBe(2);
    expect(rows[0].endoCount).toBe(1);
    expect(rows[0].score).toBeGreaterThan(rows[1].score);
  });

  it("时间窗口过滤", async () => {
    const all = await feed.getHotTopics({ timeWindow: "all", limit: 10 });
    expect(all.length).toBe(2);
  });
});

describe("最新话题流", () => {
  it("按 id 倒序返回并给出游标", async () => {
    const page1 = await feed.getLatestTopics({ limit: 1 });
    expect(page1.items).toHaveLength(1);
    expect(page1.items[0].id).toBe(coldTopicId);
    expect(page1.nextCursor).toBe(coldTopicId);

    const page2 = await feed.getLatestTopics({
      limit: 10,
      cursor: page1.nextCursor,
    });
    expect(page2.items.map(t => t.id)).toEqual([hotTopicId]);
    expect(page2.items[0].argCount).toBe(2);
  });
});

describe("分类筛选", () => {
  it("只返回对应分类", async () => {
    const tech = await feed.getTopicsByCategory({ category: "tech" });
    expect(tech.items.map(t => t.id)).toEqual([hotTopicId]);
    const art = await feed.getTopicsByCategory({ category: "art" });
    expect(art.items.map(t => t.id)).toEqual([coldTopicId]);
  });
});

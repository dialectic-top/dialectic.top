/**
 * 每日热点测试 —— 系统用户自动创建（外键约束下不再硬编码 authorId=1）、
 * 同日幂等、getDailyHot 取最新一条
 */
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { setupTestDb } from "./test-utils";

const { getDb, schema } = await setupTestDb();
const dailyHot = await import("./queries/daily-hot");

describe("每日热点", () => {
  it("首次生成成功，作者为自动创建的系统账号", async () => {
    const result = await dailyHot.generateDailyHot();
    expect(result.created).toBe(true);

    const hot = await dailyHot.getDailyHot();
    expect(hot).toBeDefined();
    expect(hot!.sourceType).toBe("system");

    const author = await getDb()
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, hot!.authorId));
    expect(author[0]?.unionId).toBe("system-daily-hot");
  });

  it("同一天重复生成被跳过", async () => {
    const again = await dailyHot.generateDailyHot();
    expect(again.created).toBe(false);
    expect(again.created === false && again.reason).toBe(
      "Already generated today"
    );

    const all = await getDb().select().from(schema.topics);
    expect(all).toHaveLength(1);
  });
});

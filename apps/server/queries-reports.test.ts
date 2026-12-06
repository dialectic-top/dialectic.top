/**
 * 举报闭环测试 —— 创建防重、目标校验、处置队列、结案与内容删除、admin 鉴权
 */
import { describe, expect, it, beforeAll } from "vitest";
import type { User } from "@dialectic/db/schema";
import { setupTestDb, createTestUser } from "./test-utils";

const { getDb, schema } = await setupTestDb();
const reports = await import("./queries/reports");
const debate = await import("./queries/debate");
const { appRouter } = await import("./router");

let reporterId: number;
let adminId: number;
let authorId: number;
let topicId: number;
let argumentId: number;

beforeAll(async () => {
  reporterId = await createTestUser(getDb, schema, "local:reporter", "举报人");
  adminId = await createTestUser(getDb, schema, "local:admin", "管理员");
  authorId = await createTestUser(getDb, schema, "local:author", "作者");
  topicId = (
    await debate.createTopic({
      title: "被举报的话题",
      category: "general",
      authorId,
    })
  ).id;
  argumentId = (
    await debate.postArgument({
      topicId,
      side: "thesis",
      body: "被举报的发言",
      authorId,
    })
  ).id;
});

function adminCaller() {
  return appRouter.createCaller({
    req: new Request("http://localhost/api/trpc"),
    resHeaders: new Headers(),
    user: { id: adminId, unionId: "local:admin", role: "admin" } as User,
  });
}

describe("创建举报", () => {
  it("对话题与发言均可举报", async () => {
    const r1 = await reports.createReport({
      reporterId,
      targetType: "topic",
      targetId: topicId,
      reason: "不当内容",
    });
    expect(r1.created).toBe(true);

    const r2 = await reports.createReport({
      reporterId,
      targetType: "argument",
      targetId: argumentId,
      reason: "人身攻击",
      detail: "补充说明",
    });
    expect(r2.created).toBe(true);
  });

  it("同一目标重复举报被去重", async () => {
    const dup = await reports.createReport({
      reporterId,
      targetType: "topic",
      targetId: topicId,
      reason: "再来一次",
    });
    expect(dup.created).toBe(false);
  });

  it("不存在的目标返回 NOT_FOUND", async () => {
    await expect(
      reports.createReport({
        reporterId,
        targetType: "topic",
        targetId: 999999,
        reason: "幻影",
      })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("处置队列", () => {
  it("listReports 带目标快照与举报人名", async () => {
    const list = await reports.listReports("pending");
    expect(list).toHaveLength(2);
    const topicReport = list.find(r => r.targetType === "topic")!;
    expect(topicReport.reporterName).toBe("举报人");
    expect(topicReport.targetSnapshot).toBe("被举报的话题");
    const argReport = list.find(r => r.targetType === "argument")!;
    expect(argReport.targetSnapshot).toContain("被举报的发言");
  });

  it("驳回：状态变更但内容保留", async () => {
    const [argReport] = (await reports.listReports("pending")).filter(
      r => r.targetType === "argument"
    );
    await reports.resolveReport({
      reportId: argReport.id,
      adminId,
      action: "dismissed",
    });
    const detail = await debate.getTopic(topicId, null);
    expect(detail?.arguments).toHaveLength(1);
  });

  it("重复结案被拒绝（条件更新）", async () => {
    const [argReport] = (await reports.listReports()).filter(
      r => r.targetType === "argument"
    );
    await expect(
      reports.resolveReport({
        reportId: argReport.id,
        adminId,
        action: "dismissed",
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("结案并删除内容：话题级联删除其论证", async () => {
    const [topicReport] = (await reports.listReports("pending")).filter(
      r => r.targetType === "topic"
    );
    await reports.resolveReport({
      reportId: topicReport.id,
      adminId,
      action: "resolved",
      deleteContent: true,
    });
    expect(await debate.getTopic(topicId, null)).toBeNull();
    // 目标已删除的举报，快照为 null 但记录仍在
    const list = await reports.listReports("resolved");
    expect(list[0].targetSnapshot).toBeNull();
    expect(list[0].status).toBe("resolved");
  });
});

describe("admin router 鉴权", () => {
  it("普通用户访问处置队列被拒", async () => {
    const caller = appRouter.createCaller({
      req: new Request("http://localhost/api/trpc"),
      resHeaders: new Headers(),
      user: { id: reporterId, unionId: "local:reporter", role: "user" } as User,
    });
    await expect(caller.admin.reports()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("admin 可列出并结案", async () => {
    // 补一条新举报供 admin 路径处置
    await debate
      .createTopic({
        title: "另一条话题",
        category: "general",
        authorId,
      })
      .then(async t => {
        await reports.createReport({
          reporterId,
          targetType: "topic",
          targetId: t.id,
          reason: "测试 admin 路径",
        });
      });

    const caller = adminCaller();
    const pending = await caller.admin.reports({ status: "pending" });
    expect(pending.length).toBeGreaterThan(0);
    const result = await caller.admin.resolveReport({
      reportId: pending[0].id,
      action: "resolved",
    });
    expect(result.success).toBe(true);
  });
});

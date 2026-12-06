/**
 * 举报查询层 —— 创建（防重复）、处置队列、结案
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { schema } from "./active";
import { getDb } from "./connection";

const { reports, topics, debateArguments, users } = schema;

// ---------------------------------------------------------------------------
// 创建举报
// ---------------------------------------------------------------------------

export async function createReport(data: {
  reporterId: number;
  targetType: "topic" | "argument";
  targetId: number;
  reason: string;
  detail?: string;
}): Promise<{ created: boolean }> {
  const db = getDb();

  // 目标必须真实存在，防止对幻影目标灌举报
  const targetExists =
    data.targetType === "topic"
      ? await db
          .select({ id: topics.id })
          .from(topics)
          .where(eq(topics.id, data.targetId))
          .limit(1)
          .then(r => r.length > 0)
      : await db
          .select({ id: debateArguments.id })
          .from(debateArguments)
          .where(eq(debateArguments.id, data.targetId))
          .limit(1)
          .then(r => r.length > 0);
  if (!targetExists) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Target not found" });
  }

  const inserted = await db
    .insert(reports)
    .values({
      reporterId: data.reporterId,
      targetType: data.targetType,
      targetId: data.targetId,
      reason: data.reason,
      detail: data.detail ?? null,
    })
    .onConflictDoNothing()
    .returning({ id: reports.id });

  return { created: inserted.length > 0 };
}

// ---------------------------------------------------------------------------
// 处置队列（admin）
// ---------------------------------------------------------------------------

export async function listReports(
  status?: "pending" | "resolved" | "dismissed"
) {
  const db = getDb();
  const rows = await db
    .select({
      report: reports,
      reporterName: users.name,
    })
    .from(reports)
    .leftJoin(users, eq(reports.reporterId, users.id))
    .where(status ? eq(reports.status, status) : undefined)
    .orderBy(desc(reports.id))
    .limit(100);

  // 目标快照：批量取话题标题 / 发言摘要，避免 N+1
  const topicIds = [
    ...new Set(
      rows
        .filter(r => r.report.targetType === "topic")
        .map(r => r.report.targetId)
    ),
  ];
  const argumentIds = [
    ...new Set(
      rows
        .filter(r => r.report.targetType === "argument")
        .map(r => r.report.targetId)
    ),
  ];

  const topicRows = topicIds.length
    ? await db
        .select({ id: topics.id, title: topics.title })
        .from(topics)
        .where(inArray(topics.id, topicIds))
    : [];
  const argumentRows = argumentIds.length
    ? await db
        .select({ id: debateArguments.id, body: debateArguments.body })
        .from(debateArguments)
        .where(inArray(debateArguments.id, argumentIds))
    : [];

  const topicMap = new Map(topicRows.map(r => [r.id, r.title]));
  const argumentMap = new Map(argumentRows.map(r => [r.id, r.body]));

  return rows.map(({ report, reporterName }) => ({
    ...report,
    reporterName: reporterName ?? null,
    // 目标可能已被删除（cascade/处置），快照为 null
    targetSnapshot:
      report.targetType === "topic"
        ? (topicMap.get(report.targetId) ?? null)
        : (argumentMap.get(report.targetId)?.slice(0, 120) ?? null),
  }));
}

// ---------------------------------------------------------------------------
// 结案
// ---------------------------------------------------------------------------

export async function resolveReport(data: {
  reportId: number;
  adminId: number;
  action: "resolved" | "dismissed";
  deleteContent?: boolean;
}) {
  const db = getDb();

  // 条件更新：只有 pending 才能结案，防并发重复处置
  const updated = await db
    .update(reports)
    .set({
      status: data.action,
      resolvedBy: data.adminId,
      resolvedAt: new Date(),
    })
    .where(and(eq(reports.id, data.reportId), eq(reports.status, "pending")))
    .returning({
      id: reports.id,
      targetType: reports.targetType,
      targetId: reports.targetId,
    });

  const report = updated.at(0);
  if (!report) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Report not found or already resolved",
    });
  }

  if (data.deleteContent && data.action === "resolved") {
    if (report.targetType === "topic") {
      // 外键 cascade：话题下的论证、背书、邀请一并清理
      await db.delete(topics).where(eq(topics.id, report.targetId));
    } else {
      await db
        .delete(debateArguments)
        .where(eq(debateArguments.id, report.targetId));
    }
  }

  return { success: true as const };
}

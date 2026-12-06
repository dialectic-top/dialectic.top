/**
 * Admin Router — 内容治理（moderator+）与站点管理（admin）
 *
 * 门禁按能力判定（docs/rbac-design.md）：举报队列对 moderator 开放，
 * 用户/角色/审计管理仅 admin。
 */
import { z } from "zod";
import { adminQuery, capabilityQuery, createRouter } from "../middleware";
import { listReports, resolveReport } from "../queries/reports";
import {
  listUsers,
  setUserRole,
  setUserQuota,
  setUserSanction,
  setTopicLocked,
  removeContent,
  listAuditLogs,
} from "../queries/admin";
import { UserRoles } from "@dialectic/contracts/rbac";

const pageInput = z
  .object({
    cursor: z.number().int().positive().optional(),
    limit: z.number().int().min(1).max(50).optional(),
  })
  .optional();

export const adminRouter = createRouter({
  // ── 内容治理（moderator+） ────────────────────────────────
  reports: capabilityQuery("reports.view")
    .input(
      z
        .object({ status: z.enum(["pending", "resolved", "dismissed"]) })
        .optional()
    )
    .query(({ input }) => listReports(input?.status)),

  resolveReport: capabilityQuery("reports.resolve")
    .input(
      z.object({
        reportId: z.number().int().positive(),
        action: z.enum(["resolved", "dismissed"]),
        deleteContent: z.boolean().optional(),
      })
    )
    .mutation(({ ctx, input }) =>
      resolveReport({ ...input, adminId: ctx.user.id })
    ),

  removeContent: capabilityQuery("content.remove")
    .input(
      z.object({
        targetType: z.enum(["topic", "argument"]),
        targetId: z.number().int().positive(),
      })
    )
    .mutation(({ ctx, input }) =>
      removeContent({
        actor: { id: ctx.user.id },
        targetType: input.targetType,
        targetId: input.targetId,
      })
    ),

  // ── 站点管理（admin） ─────────────────────────────────────
  listUsers: capabilityQuery("users.list")
    .input(
      z
        .object({
          cursor: z.number().int().positive().optional(),
          limit: z.number().int().min(1).max(50).optional(),
          query: z.string().trim().max(100).optional(),
        })
        .optional()
    )
    .query(({ input }) => listUsers(input)),

  setUserRole: adminQuery
    .input(
      z.object({
        targetUserId: z.number().int().positive(),
        role: z.enum(UserRoles),
      })
    )
    .mutation(({ ctx, input }) =>
      setUserRole({
        actor: { id: ctx.user.id, unionId: ctx.user.unionId },
        targetUserId: input.targetUserId,
        role: input.role,
      })
    ),

  setUserQuota: capabilityQuery("users.setQuota")
    .input(
      z.object({
        targetUserId: z.number().int().positive(),
        quota: z.number().int().min(0).max(100),
      })
    )
    .mutation(({ ctx, input }) =>
      setUserQuota({
        actor: { id: ctx.user.id },
        targetUserId: input.targetUserId,
        quota: input.quota,
      })
    ),

  /** 锁定/解锁议题（moderator+）：锁定后仍可浏览，禁止新发言 */
  setTopicLocked: capabilityQuery("topics.lock")
    .input(
      z.object({
        topicId: z.number().int().positive(),
        locked: z.boolean(),
      })
    )
    .mutation(({ ctx, input }) =>
      setTopicLocked({
        actor: { id: ctx.user.id },
        topicId: input.topicId,
        locked: input.locked,
      })
    ),

  /** 禁言/解禁（admin）：可登录浏览，禁止发帖 */
  setUserMuted: capabilityQuery("users.mute")
    .input(
      z.object({
        targetUserId: z.number().int().positive(),
        muted: z.boolean(),
      })
    )
    .mutation(({ ctx, input }) =>
      setUserSanction({
        actor: { id: ctx.user.id, unionId: ctx.user.unionId },
        targetUserId: input.targetUserId,
        field: "isMuted",
        value: input.muted,
      })
    ),

  /** 封禁/解封（admin）：会话层直接拒绝，视为未登录 */
  setUserBanned: capabilityQuery("users.ban")
    .input(
      z.object({
        targetUserId: z.number().int().positive(),
        banned: z.boolean(),
      })
    )
    .mutation(({ ctx, input }) =>
      setUserSanction({
        actor: { id: ctx.user.id, unionId: ctx.user.unionId },
        targetUserId: input.targetUserId,
        field: "isBanned",
        value: input.banned,
      })
    ),

  auditLogs: capabilityQuery("audit.view")
    .input(pageInput)
    .query(({ input }) => listAuditLogs(input)),
});

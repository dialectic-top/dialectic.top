/**
 * Admin Router — 内容治理（moderator+）与站点管理（admin）
 *
 * 门禁按能力判定（docs/rbac-design.md）：举报队列对 moderator 开放，
 * 用户/角色/审计管理仅 admin。
 */
import { z } from "zod";
import { adminQuery, capabilityQuery, createRouter } from "../middleware";
import { listReports, resolveReport } from "../queries/reports";
import { listUsers, setUserRole, listAuditLogs } from "../queries/admin";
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

  auditLogs: capabilityQuery("audit.view")
    .input(pageInput)
    .query(({ input }) => listAuditLogs(input)),
});

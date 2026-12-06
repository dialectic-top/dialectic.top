/**
 * Admin Router — 举报处置队列
 */
import { z } from "zod";
import { adminQuery, createRouter } from "../middleware";
import { listReports, resolveReport } from "../queries/reports";

export const adminRouter = createRouter({
  reports: adminQuery
    .input(
      z
        .object({ status: z.enum(["pending", "resolved", "dismissed"]) })
        .optional()
    )
    .query(({ input }) => listReports(input?.status)),

  resolveReport: adminQuery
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
});

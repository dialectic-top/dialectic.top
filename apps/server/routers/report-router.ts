/**
 * Report Router — 用户举报（限流经 write 桶，见 lib/ratelimit.ts）
 */
import { z } from "zod";
import { authedQuery, createRouter } from "../middleware";
import { createReport } from "../queries/reports";

export const reportRouter = createRouter({
  create: authedQuery
    .input(
      z.object({
        targetType: z.enum(["topic", "argument"]),
        targetId: z.number().int().positive(),
        reason: z.string().trim().min(2).max(100),
        detail: z.string().trim().max(2000).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      return createReport({ ...input, reporterId: ctx.user.id });
    }),
});

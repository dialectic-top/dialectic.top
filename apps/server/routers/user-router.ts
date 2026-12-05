/**
 * User Router — 用户资料 + 积分系统
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { authedQuery, createRouter } from "../middleware";
import {
  getUserProfile,
  getUserCredits,
  getCreditTransactions,
  addCredits,
} from "../queries/credits";

export const userRouter = createRouter({
  /** 获取当前用户资料 */
  profile: authedQuery.query(async ({ ctx }) => {
    const profile = await getUserProfile(ctx.user.id);
    if (!profile) {
      throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
    }
    return profile;
  }),

  /** 获取积分余额 */
  credits: authedQuery.query(async ({ ctx }) => {
    return getUserCredits(ctx.user.id);
  }),

  /** 获取积分交易记录 */
  transactions: authedQuery.query(async ({ ctx }) => {
    return getCreditTransactions(ctx.user.id);
  }),

  /** 充值积分（模拟） */
  recharge: authedQuery
    .input(z.object({ amount: z.number().int().min(1).max(10000) }))
    .mutation(async ({ ctx, input }) => {
      await addCredits({
        userId: ctx.user.id,
        amount: input.amount,
        reason: "recharge",
      });
      return { success: true, amount: input.amount };
    }),
});

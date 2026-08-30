/**
 * Invite Router — 话题邀请系统
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { authedQuery, createRouter } from "../middleware";
import {
  createInvite,
  acceptInvite,
  rejectInvite,
  listReceivedInvites,
  listSentInvites,
  getInvite,
} from "../queries/invites";

export const inviteRouter = createRouter({
  /** 创建邀请 */
  create: authedQuery
    .input(
      z.object({
        topicId: z.number().int().positive(),
        inviteeId: z.number().int().positive(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      await createInvite({
        topicId: input.topicId,
        inviterId: ctx.user.id,
        inviteeId: input.inviteeId,
      });
      return { success: true };
    }),

  /** 接受邀请 */
  accept: authedQuery
    .input(z.object({ inviteId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const invite = await getInvite(input.inviteId, ctx.user.id);
      if (!invite) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Invite not found",
        });
      }
      if (invite.status !== "pending") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Invite already ${invite.status}`,
        });
      }

      await acceptInvite(input.inviteId, ctx.user.id);
      return { success: true };
    }),

  /** 拒绝邀请 */
  reject: authedQuery
    .input(z.object({ inviteId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const invite = await getInvite(input.inviteId, ctx.user.id);
      if (!invite) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Invite not found",
        });
      }
      if (invite.status !== "pending") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Invite already ${invite.status}`,
        });
      }

      await rejectInvite(input.inviteId, ctx.user.id);
      return { success: true };
    }),

  /** 列出收到的邀请 */
  listReceived: authedQuery.query(async ({ ctx }) => {
    return listReceivedInvites(ctx.user.id);
  }),

  /** 列出发出的邀请 */
  listSent: authedQuery.query(async ({ ctx }) => {
    return listSentInvites(ctx.user.id);
  }),
});

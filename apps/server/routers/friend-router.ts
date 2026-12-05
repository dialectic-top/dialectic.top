/**
 * Friend Router — 好友系统
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { authedQuery, createRouter } from "../middleware";
import {
  createFriendRequest,
  acceptFriendRequest,
  rejectFriendRequest,
  removeFriend,
  listFriends,
  listPendingRequests,
  searchUsers,
  getFriendship,
} from "../queries/friends";

export const friendRouter = createRouter({
  /** 获取好友列表 */
  list: authedQuery.query(async ({ ctx }) => {
    return listFriends(ctx.user.id);
  }),

  /** 获取待处理的好友请求 */
  requests: authedQuery.query(async ({ ctx }) => {
    return listPendingRequests(ctx.user.id);
  }),

  /** 搜索用户 */
  search: authedQuery
    .input(z.object({ query: z.string().min(1).max(50) }))
    .query(async ({ ctx, input }) => {
      return searchUsers(input.query, ctx.user.id);
    }),

  /** 发送好友请求 */
  add: authedQuery
    .input(z.object({ addresseeId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      // 不能加自己
      if (input.addresseeId === ctx.user.id) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Cannot add yourself",
        });
      }

      // 检查是否已存在关系
      const existing = await getFriendship(ctx.user.id, input.addresseeId);
      if (existing) {
        throw new TRPCError({
          code: "CONFLICT",
          message: `Friendship already exists: ${existing.status}`,
        });
      }

      const result = await createFriendRequest({
        requesterId: ctx.user.id,
        addresseeId: input.addresseeId,
      });

      if (!result.success) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "Friendship already exists",
        });
      }

      return { success: true };
    }),

  /** 接受好友请求 */
  accept: authedQuery
    .input(z.object({ friendshipId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      await acceptFriendRequest(input.friendshipId, ctx.user.id);
      return { success: true };
    }),

  /** 拒绝好友请求 */
  reject: authedQuery
    .input(z.object({ friendshipId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      await rejectFriendRequest(input.friendshipId, ctx.user.id);
      return { success: true };
    }),

  /** 删除好友 */
  remove: authedQuery
    .input(z.object({ friendId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      await removeFriend(ctx.user.id, input.friendId);
      return { success: true };
    }),
});

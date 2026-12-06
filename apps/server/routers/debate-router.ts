import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { ArgumentSides, TopicCategories } from "@dialectic/contracts/constants";
import {
  authedQuery,
  createRouter,
  postingQuery,
  publicQuery,
} from "../middleware";
import * as debate from "../queries/debate";
import { assertSpaceAccess, getSpaceById } from "../queries/spaces";

export const debateRouter = createRouter({
  stats: publicQuery.query(() => debate.getStats()),

  list: publicQuery
    .input(
      z
        .object({
          cursor: z.number().int().positive().optional(),
          limit: z.number().int().min(1).max(50).optional(),
          spaceId: z.number().int().positive().optional(),
        })
        .optional()
    )
    .query(({ input }) => debate.listTopics(input)),

  get: publicQuery
    .input(z.object({ id: z.number().int().positive() }))
    .query(async ({ input, ctx }) => {
      const topic = await debate.getTopic(input.id, ctx.user?.id ?? null);
      // 密码空间的议题对非成员不可见（与空间本身同样的不泄露策略）
      if (topic && topic.spaceVisibility === "password") {
        await assertSpaceAccess(
          { id: topic.spaceId, visibility: "password" },
          ctx.user
        );
      }
      return topic;
    }),

  createTopic: postingQuery
    .input(
      z.object({
        title: z.string().trim().min(4).max(255),
        context: z.string().trim().max(4000).optional(),
        category: z.enum(TopicCategories),
        spaceId: z.number().int().positive().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      if (input.spaceId !== undefined) {
        const space = await getSpaceById(input.spaceId);
        if (!space) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Space not found",
          });
        }
        // 密码空间仅成员可发题；公开空间任何登录用户可发
        await assertSpaceAccess(space, ctx.user);
      }
      return debate.createTopic({ ...input, authorId: ctx.user.id });
    }),

  postArgument: postingQuery
    .input(
      z.object({
        topicId: z.number().int().positive(),
        side: z.enum(ArgumentSides),
        body: z.string().trim().min(2).max(4000),
      })
    )
    .mutation(({ input, ctx }) =>
      debate.postArgument({ ...input, authorId: ctx.user.id })
    ),

  toggleEndorse: authedQuery
    .input(z.object({ argumentId: z.number().int().positive() }))
    .mutation(({ input, ctx }) =>
      debate.toggleEndorsement(input.argumentId, ctx.user.id)
    ),
});

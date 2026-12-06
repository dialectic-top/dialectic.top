import { z } from "zod";
import { ArgumentSides, TopicCategories } from "@dialectic/contracts/constants";
import {
  authedQuery,
  createRouter,
  postingQuery,
  publicQuery,
} from "../middleware";
import * as debate from "../queries/debate";

export const debateRouter = createRouter({
  stats: publicQuery.query(() => debate.getStats()),

  list: publicQuery
    .input(
      z
        .object({
          cursor: z.number().int().positive().optional(),
          limit: z.number().int().min(1).max(50).optional(),
        })
        .optional()
    )
    .query(({ input }) => debate.listTopics(input)),

  get: publicQuery
    .input(z.object({ id: z.number().int().positive() }))
    .query(({ input, ctx }) => debate.getTopic(input.id, ctx.user?.id ?? null)),

  createTopic: postingQuery
    .input(
      z.object({
        title: z.string().trim().min(4).max(255),
        context: z.string().trim().max(4000).optional(),
        category: z.enum(TopicCategories),
      })
    )
    .mutation(({ input, ctx }) =>
      debate.createTopic({ ...input, authorId: ctx.user.id })
    ),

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

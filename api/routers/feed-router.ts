/**
 * Feed Router — 广场信息流
 *
 * 热榜、最新话题、分类筛选
 */
import { z } from "zod";
import { createRouter, publicQuery } from "../middleware";
import {
  getHotTopics,
  getLatestTopics,
  getTopicsByCategory,
} from "../queries/feed";
import { generateDailyHot, getDailyHot } from "../queries/daily-hot";

export const feedRouter = createRouter({
  /** 热榜 */
  hot: publicQuery
    .input(
      z
        .object({
          timeWindow: z.enum(["24h", "7d", "30d", "all"]).optional(),
          limit: z.number().int().min(1).max(50).optional(),
        })
        .optional()
    )
    .query(async ({ input }) => {
      return getHotTopics({
        timeWindow: input?.timeWindow,
        limit: input?.limit,
      });
    }),

  /** 最新话题 */
  latest: publicQuery
    .input(
      z
        .object({
          cursor: z.number().int().positive().optional(),
          limit: z.number().int().min(1).max(50).optional(),
        })
        .optional()
    )
    .query(async ({ input }) => {
      return getLatestTopics({
        cursor: input?.cursor,
        limit: input?.limit,
      });
    }),

  /** 按分类筛选 */
  byCategory: publicQuery
    .input(
      z.object({
        category: z.string().min(1),
        cursor: z.number().int().positive().optional(),
        limit: z.number().int().min(1).max(50).optional(),
      })
    )
    .query(async ({ input }) => {
      return getTopicsByCategory({
        category: input.category,
        cursor: input?.cursor,
        limit: input?.limit,
      });
    }),

  /** 每日热点 */
  dailyHot: publicQuery.query(async () => {
    await generateDailyHot();
    return getDailyHot();
  }),
});

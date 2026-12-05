/**
 * AI Router — tRPC 路由
 *
 * 提供 AI 对话接口，返回 ReadableStream 流式输出
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { authedQuery, createRouter } from "../middleware";
import { createChatStream } from "@dialectic/ai/factory";
import {
  getAIConfig,
  getDefaultAIConfig,
  listAIConfigs,
  createAIConfig,
  deleteAIConfig,
  decryptApiKey,
} from "../queries/ai-config";

export const aiRouter = createRouter({
  /** 列出用户的所有 AI 配置 */
  listConfigs: authedQuery.query(async ({ ctx }) => {
    return listAIConfigs(ctx.user.id);
  }),

  /** 获取默认 AI 配置 */
  getDefaultConfig: authedQuery.query(async ({ ctx }) => {
    return getDefaultAIConfig(ctx.user.id);
  }),

  /** 创建 AI 配置 */
  createConfig: authedQuery
    .input(
      z.object({
        provider: z.enum(["deepseek", "openai", "anthropic", "ollama"]),
        apiKey: z.string().min(1),
        model: z.string().min(1),
        temperature: z.string().optional(),
        systemPrompt: z.string().optional(),
        baseUrl: z.string().optional(),
        isDefault: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      await createAIConfig({
        userId: ctx.user.id,
        ...input,
      });
      return { success: true };
    }),

  /** 删除 AI 配置 */
  deleteConfig: authedQuery
    .input(z.object({ configId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      await deleteAIConfig(ctx.user.id, input.configId);
      return { success: true };
    }),

  /** AI 对话 — 返回 ReadableStream */
  chat: authedQuery
    .input(
      z.object({
        configId: z.number().int().positive().optional(),
        messages: z.array(
          z.object({
            role: z.enum(["system", "user", "assistant"]),
            content: z.string(),
          })
        ),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // 获取配置
      const config = input.configId
        ? await getAIConfig(ctx.user.id, input.configId)
        : await getDefaultAIConfig(ctx.user.id);

      if (!config) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "AI config not found. Please configure your API key first.",
        });
      }

      // 解密 API Key
      let apiKey: string;
      try {
        apiKey = await decryptApiKey(config.encryptedApiKey);
      } catch {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to decrypt API key",
        });
      }

      // 创建流
      const stream = createChatStream(config.provider, {
        apiKey,
        model: config.model,
        messages: input.messages,
        temperature: parseFloat(config.temperature ?? "0.7"),
        baseUrl: config.baseUrl ?? undefined,
      });

      return stream;
    }),
});

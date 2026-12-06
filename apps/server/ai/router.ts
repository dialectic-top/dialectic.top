/**
 * AI Router — tRPC 路由
 *
 * 提供 AI 对话接口，返回 ReadableStream 流式输出
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { authedQuery, createRouter } from "../middleware";
import { createChatStream } from "@dialectic/ai/factory";
import { collectStreamText } from "@dialectic/ai/collect";
import {
  getAIConfig,
  getDefaultAIConfig,
  listAIConfigs,
  createAIConfig,
  deleteAIConfig,
  decryptApiKey,
  sanitizeBaseUrl,
  isOllamaBaseUrlAllowed,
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
      // baseUrl 仅 Ollama 允许（云端 Provider 覆盖 baseUrl 会把 API Key
      // 发往任意域名）；Ollama 地址须为 http/https 且非云元数据端点
      if (input.baseUrl) {
        if (input.provider !== "ollama") {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "baseUrl is only supported for the ollama provider",
          });
        }
        if (!isOllamaBaseUrlAllowed(input.baseUrl)) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "Invalid baseUrl: must be http(s) and not a metadata endpoint",
          });
        }
      }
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

  /** AI 对话 — 服务端收集完整响应，返回纯文本 */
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

      // 创建流并收集完整响应（tRPC 无法序列化 ReadableStream）
      let body: string;
      try {
        body = await collectStreamText(
          createChatStream(config.provider, {
            apiKey,
            model: config.model,
            messages: input.messages,
            temperature: parseFloat(config.temperature ?? "0.7"),
            baseUrl: sanitizeBaseUrl(config.provider, config.baseUrl),
          })
        );
      } catch (err) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `AI provider error: ${err instanceof Error ? err.message : String(err)}`,
        });
      }

      return { body: body.trim() };
    }),
});

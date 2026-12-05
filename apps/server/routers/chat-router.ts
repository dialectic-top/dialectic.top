/**
 * Chat Router — AI 对话系统
 *
 * 支持 1v1 AI 聊天和 Agent 私聊
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { authedQuery, createRouter } from "../middleware";
import {
  createSession,
  listSessions,
  getSession,
  deleteSession,
  getMessages,
  saveMessage,
  updateSessionTime,
} from "../queries/chat";
import { getAgentById } from "../queries/agents";
import { getDefaultAIConfig, decryptApiKey } from "../queries/ai-config";
import { createChatStream } from "@dialectic/ai/factory";

export const chatRouter = createRouter({
  // -------------------------------------------------------------------------
  // 会话管理
  // -------------------------------------------------------------------------

  /** 创建会话 */
  createSession: authedQuery
    .input(
      z.object({
        title: z.string().max(100).optional(),
        agentId: z.number().int().positive().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // 如果指定了 agentId，验证归属
      if (input.agentId) {
        const agent = await getAgentById(input.agentId);
        if (!agent || agent.ownerId !== ctx.user.id) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Agent not found",
          });
        }
      }

      await createSession(ctx.user.id, input);
      return { success: true };
    }),

  /** 列出会话 */
  listSessions: authedQuery.query(async ({ ctx }) => {
    return listSessions(ctx.user.id);
  }),

  /** 获取会话详情 */
  getSession: authedQuery
    .input(z.object({ sessionId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const session = await getSession(input.sessionId, ctx.user.id);
      if (!session) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Session not found",
        });
      }
      return session;
    }),

  /** 删除会话 */
  deleteSession: authedQuery
    .input(z.object({ sessionId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      await deleteSession(input.sessionId, ctx.user.id);
      return { success: true };
    }),

  // -------------------------------------------------------------------------
  // 消息
  // -------------------------------------------------------------------------

  /** 获取历史消息 */
  getMessages: authedQuery
    .input(
      z.object({
        sessionId: z.number().int().positive(),
        cursor: z.number().int().positive().optional(),
        limit: z.number().int().min(1).max(100).optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      // 验证会话归属
      const session = await getSession(input.sessionId, ctx.user.id);
      if (!session) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Session not found",
        });
      }

      return getMessages(input);
    }),

  /** 发送消息 — 返回 ReadableStream */
  sendMessage: authedQuery
    .input(
      z.object({
        sessionId: z.number().int().positive(),
        content: z.string().min(1).max(10000),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // 1. 验证会话归属
      const session = await getSession(input.sessionId, ctx.user.id);
      if (!session) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Session not found",
        });
      }

      // 2. 保存用户消息
      await saveMessage({
        sessionId: input.sessionId,
        role: "user",
        content: input.content,
      });

      // 3. 获取历史消息（最近 10 条作为上下文）
      const history = await getMessages({
        sessionId: input.sessionId,
        limit: 10,
      });

      // 4. 确定 AI 配置
      let provider: string;
      let model: string;
      let temperature: number;
      let systemPrompt: string | undefined;
      let apiKey: string;

      if (session.agent) {
        // Agent 模式：使用 Agent 的配置
        const agent = session.agent;
        provider = agent.modelProvider;
        model = agent.model;
        temperature = parseFloat(agent.temperature ?? "0.7");
        systemPrompt = agent.systemPrompt ?? undefined;

        // Agent 模式仍需用户的 AI 配置来获取 API Key
        const aiConfig = await getDefaultAIConfig(ctx.user.id);
        if (!aiConfig) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message:
              "AI config not found. Please configure your API key first.",
          });
        }
        try {
          apiKey = await decryptApiKey(aiConfig.encryptedApiKey);
        } catch {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to decrypt API key",
          });
        }
      } else {
        // 普通模式：使用默认 AI 配置
        const aiConfig = await getDefaultAIConfig(ctx.user.id);
        if (!aiConfig) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message:
              "AI config not found. Please configure your API key first.",
          });
        }
        provider = aiConfig.provider;
        model = aiConfig.model;
        temperature = parseFloat(aiConfig.temperature ?? "0.7");
        try {
          apiKey = await decryptApiKey(aiConfig.encryptedApiKey);
        } catch {
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "Failed to decrypt API key",
          });
        }
      }

      // 5. 构建 messages
      const messages: {
        role: "system" | "user" | "assistant";
        content: string;
      }[] = [];

      if (systemPrompt) {
        messages.push({ role: "system", content: systemPrompt });
      }

      // 添加历史消息（正序）
      for (const msg of history.items) {
        messages.push({
          role: msg.role as "user" | "assistant" | "system",
          content: msg.content,
        });
      }

      // 添加当前消息
      messages.push({ role: "user", content: input.content });

      // 6. 创建流
      const stream = createChatStream(provider, {
        apiKey,
        model,
        messages,
        temperature,
      });

      // 7. 更新会话时间
      await updateSessionTime(input.sessionId);

      // 8. 返回流（前端负责读取并保存 AI 回复）
      // 注意：tRPC 对 ReadableStream 支持有限，这里返回流对象
      return stream;
    }),
});

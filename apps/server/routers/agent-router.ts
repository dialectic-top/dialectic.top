/**
 * Agent Router — AI 公民管理
 *
 * Agent CRUD、派遣、发言
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { authedQuery, createRouter, postingQuery } from "../middleware";
import {
  listAgents,
  getAgent,
  createAgent,
  updateAgent,
  deleteAgent,
  assignAgent,
  unassignAgent,
  listAssignments,
  getAssignment,
  saveAgentArgument,
} from "../queries/agents";
import { getTopic } from "../queries/debate";
import {
  getAIConfig,
  getDefaultAIConfig,
  decryptApiKey,
  sanitizeBaseUrl,
} from "../queries/ai-config";
import { createChatStream } from "@dialectic/ai/factory";
import { collectStreamText } from "@dialectic/ai/collect";
import { buildAgentPrompt } from "../lib/agent-prompt";

export const agentRouter = createRouter({
  // -------------------------------------------------------------------------
  // CRUD
  // -------------------------------------------------------------------------

  /** 列出用户的所有 Agent */
  list: authedQuery.query(async ({ ctx }) => {
    return listAgents(ctx.user.id);
  }),

  /** 获取单个 Agent */
  get: authedQuery
    .input(z.object({ id: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const agent = await getAgent(input.id, ctx.user.id);
      if (!agent) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Agent not found" });
      }
      return agent;
    }),

  /** 创建 Agent */
  create: authedQuery
    .input(
      z.object({
        aiConfigId: z.number().int().positive(),
        name: z.string().min(1).max(64),
        persona: z.string().max(2000).optional(),
        temperature: z.number().min(0).max(2).optional(),
        systemPrompt: z.string().max(4000).optional(),
        isUndercover: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // 获取 AI 配置，提取 provider 和 model
      const aiConfig = await getAIConfig(ctx.user.id, input.aiConfigId);
      if (!aiConfig) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "AI config not found",
        });
      }

      // 配额检查在 INSERT 内原子完成（见 queries/agents.createAgent）
      const { created } = await createAgent({
        ownerId: ctx.user.id,
        aiConfigId: input.aiConfigId,
        name: input.name,
        persona: input.persona,
        modelProvider: aiConfig.provider,
        model: aiConfig.model,
        temperature: input.temperature,
        systemPrompt: input.systemPrompt,
        isUndercover: input.isUndercover,
      });
      if (!created) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message:
            "Agent quota exceeded. Upgrade your plan to create more agents.",
        });
      }

      return { success: true };
    }),

  /** 更新 Agent */
  update: authedQuery
    .input(
      z.object({
        id: z.number().int().positive(),
        name: z.string().min(1).max(64).optional(),
        persona: z.string().max(2000).optional(),
        model: z.string().min(1).optional(),
        temperature: z.number().min(0).max(2).optional(),
        systemPrompt: z.string().max(4000).optional(),
        isUndercover: z.boolean().optional(),
        isActive: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input;
      await updateAgent(id, ctx.user.id, data);
      return { success: true };
    }),

  /** 删除 Agent */
  delete: authedQuery
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      await deleteAgent(input.id, ctx.user.id);
      return { success: true };
    }),

  // -------------------------------------------------------------------------
  // 派遣
  // -------------------------------------------------------------------------

  /** 派遣 Agent 到话题 */
  assign: authedQuery
    .input(
      z.object({
        agentId: z.number().int().positive(),
        topicId: z.number().int().positive(),
        side: z.enum(["thesis", "antithesis", "synthesis"]),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // 验证 Agent 归属
      const agent = await getAgent(input.agentId, ctx.user.id);
      if (!agent) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Agent not found" });
      }

      const { id, created } = await assignAgent(input);
      return { success: true, assignmentId: id, created };
    }),

  /** 取消派遣 */
  unassign: authedQuery
    .input(z.object({ assignmentId: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      await unassignAgent(input.assignmentId, ctx.user.id);
      return { success: true };
    }),

  /** 列出派遣记录 */
  listAssignments: authedQuery
    .input(z.object({ agentId: z.number().int().positive() }).optional())
    .query(async ({ ctx, input }) => {
      return listAssignments(ctx.user.id, input?.agentId);
    }),

  // -------------------------------------------------------------------------
  // 发言
  // -------------------------------------------------------------------------

  /** Agent 在话题中发言 */
  speak: postingQuery
    .input(
      z.object({
        assignmentId: z.number().int().positive(),
        context: z.string().max(4000).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // 1. 获取派遣记录
      const assignment = await getAssignment(input.assignmentId);
      if (!assignment) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Assignment not found",
        });
      }

      // 2. 验证 Agent 归属
      const agent = await getAgent(assignment.agentId, ctx.user.id);
      if (!agent) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Agent not found" });
      }

      // 3. 获取话题信息
      const topic = await getTopic(assignment.topicId, ctx.user.id);
      if (!topic) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Topic not found",
        });
      }

      // 4. 获取 AI 配置（Agent 绑定的配置或用户的默认配置）
      const aiConfig = agent.aiConfigId
        ? await getAIConfig(ctx.user.id, agent.aiConfigId)
        : await getDefaultAIConfig(ctx.user.id);
      if (!aiConfig) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "AI config not found. Please configure your API key first.",
        });
      }

      // 5. 解密 API Key
      let apiKey: string;
      try {
        apiKey = await decryptApiKey(aiConfig.encryptedApiKey);
      } catch {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to decrypt API key",
        });
      }

      // 6. 构建系统提示词
      const systemPrompt = buildAgentPrompt(
        agent,
        topic,
        assignment.side,
        input.context
      );

      // 7. 调用 AI 生成论证（服务端收集完整响应）
      let body: string;
      try {
        body = await collectStreamText(
          createChatStream(aiConfig.provider, {
            apiKey,
            model: agent.model,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: "请发表你的观点。" },
            ],
            temperature: parseFloat(agent.temperature ?? "0.7"),
            baseUrl: sanitizeBaseUrl(aiConfig.provider, aiConfig.baseUrl),
          })
        );
      } catch (err) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `AI provider error: ${err instanceof Error ? err.message : String(err)}`,
        });
      }

      if (!body.trim()) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Agent failed to generate argument",
        });
      }

      // 9. 保存到 debate_arguments
      await saveAgentArgument({
        topicId: assignment.topicId,
        side: assignment.side,
        body: body.trim(),
        authorId: ctx.user.id,
        agentId: agent.id,
      });

      return { success: true, body: body.trim() };
    }),

  // -------------------------------------------------------------------------
  // 调教台试跑
  // -------------------------------------------------------------------------

  /**
   * 试跑发言：与 speak 完全相同的提示词管线（lib/agent-prompt），
   * 只生成不入库，并回传合成后的完整提示词供调教对照。
   */
  preview: authedQuery
    .input(
      z
        .object({
          agentId: z.number().int().positive(),
          topicId: z.number().int().positive().optional(),
          topicTitle: z.string().trim().min(2).max(200).optional(),
          topicContext: z.string().max(4000).optional(),
          side: z.enum(["thesis", "antithesis", "synthesis"]),
        })
        .refine(v => v.topicId !== undefined || v.topicTitle !== undefined, {
          message: "topicId or topicTitle required",
        })
    )
    .mutation(async ({ ctx, input }) => {
      const agent = await getAgent(input.agentId, ctx.user.id);
      if (!agent) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Agent not found" });
      }

      let topic: { title: string; context?: string | null };
      if (input.topicId) {
        const real = await getTopic(input.topicId, ctx.user.id);
        if (!real) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Topic not found",
          });
        }
        topic = real;
      } else {
        topic = { title: input.topicTitle!, context: input.topicContext };
      }

      const aiConfig = agent.aiConfigId
        ? await getAIConfig(ctx.user.id, agent.aiConfigId)
        : await getDefaultAIConfig(ctx.user.id);
      if (!aiConfig) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "AI config not found. Please configure your API key first.",
        });
      }

      let apiKey: string;
      try {
        apiKey = await decryptApiKey(aiConfig.encryptedApiKey);
      } catch {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Failed to decrypt API key",
        });
      }

      const systemPrompt = buildAgentPrompt(agent, topic, input.side);

      let body: string;
      try {
        body = await collectStreamText(
          createChatStream(aiConfig.provider, {
            apiKey,
            model: agent.model,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: "请发表你的观点。" },
            ],
            temperature: parseFloat(agent.temperature ?? "0.7"),
            baseUrl: sanitizeBaseUrl(aiConfig.provider, aiConfig.baseUrl),
          })
        );
      } catch (err) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: `AI provider error: ${err instanceof Error ? err.message : String(err)}`,
        });
      }

      if (!body.trim()) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: "Agent failed to generate argument",
        });
      }

      return { body: body.trim(), systemPrompt };
    }),
});

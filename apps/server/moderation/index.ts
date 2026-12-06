/**
 * 内容审核入口 —— 先审后发，全部结果落 moderation_logs 留痕。
 *
 * 接入点（写路径）：createTopic / postArgument / registerLocal /
 * saveAgentArgument。Arena 期的 turns 写入复用同一入口。
 *
 * 当前链路只有本地词表（亚毫秒），同步拒绝即可；引入第三方 API 时
 * 此处统一加超时与熔断。
 */
import { TRPCError } from "@trpc/server";
import { schema } from "../queries/active";
import { getDb } from "../queries/connection";
import { listModerationProviders } from "./registry";
import type { ModerationTargetType, ModerationVerdict } from "./types";

const { moderationLogs } = schema;

interface ProviderResult {
  provider: string;
  pass: boolean;
  labels?: string[];
  latencyMs: number;
}

export async function checkContent(
  text: string,
  targetType: ModerationTargetType,
  targetId?: number
): Promise<ModerationVerdict> {
  const results: ProviderResult[] = [];
  let verdict: ModerationVerdict = { pass: true };
  let blockedBy = "";

  for (const provider of listModerationProviders()) {
    const start = Date.now();
    const v = await provider.check(text);
    results.push({
      provider: provider.name,
      pass: v.pass,
      ...(!v.pass && { labels: v.labels }),
      latencyMs: Date.now() - start,
    });
    if (!v.pass) {
      verdict = v;
      blockedBy = provider.name;
      break;
    }
  }

  const totalLatency = results.reduce((sum, r) => sum + r.latencyMs, 0);
  // 留痕：无审核记录则无法排查误伤，也无法向监管自证
  await getDb()
    .insert(moderationLogs)
    .values({
      targetType,
      targetId: targetId ?? null,
      provider: blockedBy || "all-pass",
      verdict: verdict.pass ? "pass" : "block",
      detail: JSON.stringify({ results }),
      latencyMs: totalLatency,
    });

  return verdict;
}

/** 审核不通过时以 BAD_REQUEST 拒绝（tRPC 会把 TRPCError 透传给客户端） */
export async function assertContentAllowed(
  text: string,
  targetType: ModerationTargetType,
  targetId?: number
): Promise<void> {
  const verdict = await checkContent(text, targetType, targetId);
  if (!verdict.pass) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `${verdict.reason}（${verdict.labels.join("、")}）`,
    });
  }
}

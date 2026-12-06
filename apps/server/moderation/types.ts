/**
 * 内容审核抽象层 —— 类型定义
 *
 * 模式对齐 @dialectic/ai 的 provider 注册表：本地词表为内置 provider，
 * 第三方内容安全 API（webhook）预留同一接口。
 */

/** 审核目标类型 —— 与 db schema 的 moderation_target 枚举一致；Arena 期预留 turn/room */
export type ModerationTargetType =
  "topic" | "argument" | "username" | "agent_argument";

export type ModerationVerdict =
  { pass: true } | { pass: false; reason: string; labels: string[] };

export interface ModerationProvider {
  name: string;
  check(text: string): ModerationVerdict | Promise<ModerationVerdict>;
}

/**
 * Anthropic Provider Adapter
 *
 * 预留实现，Anthropic API 使用不同的消息格式和流式协议
 */
import type { ChatOptions, ChatStream, AIProvider } from "../types";

export const anthropicProvider: AIProvider = {
  name: "anthropic",
  baseUrl: "https://api.anthropic.com",
  defaultModel: "claude-3-sonnet-20240229",
  supportsStreaming: true,
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function createAnthropicStream(_options: ChatOptions): ChatStream {
  // TODO: 实现 Anthropic Messages API 流式适配
  // Anthropic 使用不同的 SSE 格式，需要单独解析
  throw new Error("Anthropic adapter not yet implemented");
}

/**
 * AI Provider Adapter — 统一类型定义
 *
 * 可移植：使用 Web Streams API，所有现代运行时原生支持
 */

export interface AIProvider {
  name: string;
  baseUrl: string;
  defaultModel: string;
  supportsStreaming: boolean;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatOptions {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  apiKey: string;
  baseUrl?: string; // 用于 Ollama 等本地模型
}

export interface ChatChunk {
  content: string; // 增量文本
  done: boolean; // 是否结束
  usage?: TokenUsage; // 最终 chunk 包含用量
}

export interface TokenUsage {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
}

export type ChatStream = ReadableStream<ChatChunk>;

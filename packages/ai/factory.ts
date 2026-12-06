/**
 * AI Provider Factory
 *
 * 统一入口：根据 provider 名称创建对应的 ChatStream。
 * 元信息与构造函数登记在同一注册表，新增 provider 只需加一行。
 */
import type { ChatOptions, ChatStream, AIProvider } from "./types";
import { deepseekProvider, createDeepSeekStream } from "./providers/deepseek";
import { openaiProvider, createOpenAIStream } from "./providers/openai";
import {
  anthropicProvider,
  createAnthropicStream,
} from "./providers/anthropic";
import { ollamaProvider, createOllamaStream } from "./providers/ollama";

interface ProviderEntry {
  meta: AIProvider;
  create: (options: ChatOptions) => ChatStream;
}

const providers: Record<string, ProviderEntry> = {
  deepseek: { meta: deepseekProvider, create: createDeepSeekStream },
  openai: { meta: openaiProvider, create: createOpenAIStream },
  anthropic: { meta: anthropicProvider, create: createAnthropicStream },
  ollama: { meta: ollamaProvider, create: createOllamaStream },
};

export function getProvider(name: string): AIProvider | undefined {
  return providers[name]?.meta;
}

export function listProviders(): AIProvider[] {
  return Object.values(providers).map(p => p.meta);
}

export function createChatStream(
  providerName: string,
  options: ChatOptions
): ChatStream {
  const entry = providers[providerName];
  if (!entry) {
    throw new Error(`Unknown AI provider: ${providerName}`);
  }
  return entry.create(options);
}

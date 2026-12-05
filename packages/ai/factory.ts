/**
 * AI Provider Factory
 *
 * 统一入口：根据 provider 名称创建对应的 ChatStream
 */
import type { ChatOptions, ChatStream, AIProvider } from "./types";
import { deepseekProvider, createDeepSeekStream } from "./providers/deepseek";
import { openaiProvider, createOpenAIStream } from "./providers/openai";
import {
  anthropicProvider,
  createAnthropicStream,
} from "./providers/anthropic";
import { ollamaProvider, createOllamaStream } from "./providers/ollama";

const providers: Record<string, AIProvider> = {
  deepseek: deepseekProvider,
  openai: openaiProvider,
  anthropic: anthropicProvider,
  ollama: ollamaProvider,
};

export function getProvider(name: string): AIProvider | undefined {
  return providers[name];
}

export function listProviders(): AIProvider[] {
  return Object.values(providers);
}

export function createChatStream(
  providerName: string,
  options: ChatOptions
): ChatStream {
  switch (providerName) {
    case "deepseek":
      return createDeepSeekStream(options);
    case "openai":
      return createOpenAIStream(options);
    case "anthropic":
      return createAnthropicStream(options);
    case "ollama":
      return createOllamaStream(options);
    default:
      throw new Error(`Unknown AI provider: ${providerName}`);
  }
}

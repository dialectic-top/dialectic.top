/**
 * DeepSeek Provider Adapter
 *
 * DeepSeek API 兼容 OpenAI 格式，可直接复用 OpenAI 的流式解析逻辑
 */
import type { ChatOptions, ChatStream, AIProvider, ChatChunk } from "../types";

export const deepseekProvider: AIProvider = {
  name: "deepseek",
  baseUrl: "https://api.deepseek.com",
  defaultModel: "deepseek-chat",
  supportsStreaming: true,
};

export function createDeepSeekStream(options: ChatOptions): ChatStream {
  const { apiKey, model, messages, temperature, maxTokens, baseUrl } = options;

  return new ReadableStream<ChatChunk>({
    async start(controller) {
      const url = `${baseUrl ?? deepseekProvider.baseUrl}/v1/chat/completions`;

      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages,
          temperature,
          max_tokens: maxTokens,
          stream: true,
        }),
      });

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        controller.error(
          new Error(`DeepSeek API error ${response.status}: ${text}`)
        );
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        controller.error(new Error("No response body"));
        return;
      }

      const decoder = new TextDecoder();
      let buffer = "";

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed || trimmed === "data: [DONE]") continue;
            if (!trimmed.startsWith("data: ")) continue;

            try {
              const data = JSON.parse(trimmed.slice(6));
              const delta = data.choices?.[0]?.delta;
              const content = delta?.content ?? "";
              const finishReason = data.choices?.[0]?.finish_reason;

              if (content || finishReason) {
                controller.enqueue({
                  content,
                  done: finishReason != null,
                  usage: data.usage
                    ? {
                        promptTokens: data.usage.prompt_tokens,
                        completionTokens: data.usage.completion_tokens,
                        totalTokens: data.usage.total_tokens,
                      }
                    : undefined,
                });
              }
            } catch {
              // 忽略解析失败的行
            }
          }
        }
      } catch (err) {
        controller.error(err instanceof Error ? err : new Error(String(err)));
      } finally {
        reader.releaseLock();
        controller.close();
      }
    },
  });
}

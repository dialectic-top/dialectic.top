/**
 * Ollama Provider Adapter
 *
 * 本地模型支持，Ollama API 格式与 OpenAI 不同
 */
import type { ChatOptions, ChatStream, AIProvider, ChatChunk } from "../types";

export const ollamaProvider: AIProvider = {
  name: "ollama",
  baseUrl: "http://localhost:11434",
  defaultModel: "llama3.1",
  supportsStreaming: true,
};

export function createOllamaStream(options: ChatOptions): ChatStream {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { apiKey: _apiKey, model, messages, temperature, baseUrl } = options;

  return new ReadableStream<ChatChunk>({
    async start(controller) {
      const url = `${baseUrl ?? ollamaProvider.baseUrl}/api/chat`;

      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages,
          stream: true,
          options: {
            temperature,
          },
        }),
      });

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        controller.error(
          new Error(`Ollama API error ${response.status}: ${text}`)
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
            if (!line.trim()) continue;

            try {
              const data = JSON.parse(line);
              const content = data.message?.content ?? "";
              const isDone = data.done === true;

              if (content || isDone) {
                controller.enqueue({
                  content,
                  done: isDone,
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

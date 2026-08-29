# AI Provider Adapter 设计

## 核心原则

> **Cloudflare Workers 只是暂时的部署目标**。AI 引擎必须能在 Node.js、Deno、Bun 等任何运行时运行，不依赖 Workers 特有 API。

## 架构分层

```
┌─────────────────────────────────────────┐
│           用户配置层 (User Config)         │
│  - 选择 Provider (deepseek/openai/ollama) │
│  - 填写 API Key                          │
│  - 设置模型参数 (temperature 等)          │
└─────────────────────────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────┐
│         AI Provider Adapter              │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐   │
│  │DeepSeek │ │ OpenAI  │ │ Ollama  │   │
│  │ Adapter │ │ Adapter │ │ Adapter │   │
│  └────┬────┘ └────┬────┘ └────┬────┘   │
│       └─────────────┴───────────┘       │
│                   │                     │
│         ┌─────────┴─────────┐           │
│         │   Unified API     │           │
│         │  (createChatStream)│           │
│         └─────────┬─────────┘           │
└─────────────────────────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────┐
│         运行时抽象层 (Runtime)            │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐   │
│  │ Node.js │ │ Workers │ │  Deno   │   │
│  │ fetch   │ │ fetch   │ │ fetch   │   │
│  │ Readable│ │ Readable│ │ Readable│   │
│  │ Stream  │ │ Stream  │ │ Stream  │   │
│  └─────────┘ └─────────┘ └─────────┘   │
└─────────────────────────────────────────┘
```

## 统一接口

```typescript
// api/ai/types.ts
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

// 统一返回类型：Web Streams ReadableStream
export type ChatStream = ReadableStream<ChatChunk>;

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
```

## Provider 实现

### DeepSeek Adapter

```typescript
// api/ai/providers/deepseek.ts
import type { ChatOptions, ChatStream, AIProvider } from "../types";

export const deepseekProvider: AIProvider = {
  name: "deepseek",
  baseUrl: "https://api.deepseek.com",
  defaultModel: "deepseek-chat",
  supportsStreaming: true,
};

export function createDeepSeekStream(options: ChatOptions): ChatStream {
  const { apiKey, model, messages, temperature, maxTokens } = options;

  return new ReadableStream({
    async start(controller) {
      const response = await fetch(
        `${options.baseUrl ?? deepseekProvider.baseUrl}/v1/chat/completions`,
        {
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
        }
      );

      if (!response.ok) {
        controller.error(new Error(`DeepSeek API error: ${response.status}`));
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
            if (line.trim() === "" || line.trim() === "data: [DONE]") continue;
            if (!line.startsWith("data: ")) continue;

            try {
              const data = JSON.parse(line.slice(6));
              const content = data.choices?.[0]?.delta?.content ?? "";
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
      } finally {
        reader.releaseLock();
        controller.close();
      }
    },
  });
}
```

### OpenAI Adapter

```typescript
// api/ai/providers/openai.ts
// 与 DeepSeek 几乎相同（OpenAI 兼容格式）
// 仅 baseUrl 和默认模型不同
export const openaiProvider: AIProvider = {
  name: "openai",
  baseUrl: "https://api.openai.com",
  defaultModel: "gpt-4o-mini",
  supportsStreaming: true,
};

// createOpenAIStream 实现与 DeepSeek 相同（兼容格式）
```

### Ollama Adapter（本地模型）

```typescript
// api/ai/providers/ollama.ts
export const ollamaProvider: AIProvider = {
  name: "ollama",
  baseUrl: "http://localhost:11434",
  defaultModel: "llama3.1",
  supportsStreaming: true,
};

// Ollama API 格式不同，需要单独适配
// 但接口统一为 ChatStream
```

## 工厂函数

```typescript
// api/ai/factory.ts
import { deepseekProvider, createDeepSeekStream } from "./providers/deepseek";
import { openaiProvider, createOpenAIStream } from "./providers/openai";
import { ollamaProvider, createOllamaStream } from "./providers/ollama";
import type { ChatOptions, ChatStream, AIProvider } from "./types";

const providers: Record<string, AIProvider> = {
  deepseek: deepseekProvider,
  openai: openaiProvider,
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
    case "ollama":
      return createOllamaStream(options);
    default:
      throw new Error(`Unknown provider: ${providerName}`);
  }
}
```

## API Key 存储

```typescript
// api/queries/ai-config.ts
import { eq } from "drizzle-orm";
import { getDb } from "./connection";
import { schema } from "./active";

const { aiConfigs } = schema;

export interface AIConfigInput {
  userId: number;
  provider: string;
  apiKey: string; // 加密存储
  model: string;
  temperature?: number;
  systemPrompt?: string;
  baseUrl?: string; // Ollama 等本地模型需要
}

// 使用 APP_SECRET 对称加密 API Key
// 加密在服务端进行，密钥不落地
async function encryptApiKey(
  plainKey: string,
  secret: string
): Promise<string> {
  // 使用 Web Crypto API（Node.js 18+ 和 Workers 都支持）
  const encoder = new TextEncoder();
  const keyData = encoder.encode(secret);

  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyData,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"]
  );

  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    cryptoKey,
    encoder.encode(plainKey)
  );

  // iv + encrypted 拼接后 base64
  const combined = new Uint8Array(iv.length + encrypted.byteLength);
  combined.set(iv);
  combined.set(new Uint8Array(encrypted), iv.length);

  return btoa(String.fromCharCode(...combined));
}

async function decryptApiKey(
  encrypted: string,
  secret: string
): Promise<string> {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  const keyData = encoder.encode(secret);

  const combined = new Uint8Array(
    atob(encrypted)
      .split("")
      .map(c => c.charCodeAt(0))
  );

  const iv = combined.slice(0, 12);
  const data = combined.slice(12);

  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyData,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );

  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    cryptoKey,
    data
  );

  return decoder.decode(decrypted);
}
```

## 流式输出到前端

```typescript
// api/ai/router.ts (tRPC)
import { z } from "zod";
import { authedQuery, createRouter } from "../middleware";
import { createChatStream } from "./factory";
import { getAIConfig } from "../queries/ai-config";
import { env } from "../lib/env";

export const aiRouter = createRouter({
  chat: authedQuery
    .input(
      z.object({
        agentId: z.number().optional(), // 使用 Agent 配置
        messages: z.array(
          z.object({
            role: z.enum(["system", "user", "assistant"]),
            content: z.string(),
          })
        ),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const config = await getAIConfig(ctx.user.id, input.agentId);
      if (!config) {
        throw new Error("AI config not found");
      }

      const apiKey = await decryptApiKey(config.encryptedApiKey, env.appSecret);

      const stream = createChatStream(config.provider, {
        apiKey,
        model: config.model,
        messages: input.messages,
        temperature: config.temperature,
        baseUrl: config.baseUrl,
      });

      // 返回 ReadableStream
      // 前端使用 response.body.getReader() 读取
      return stream;
    }),
});
```

## 前端流式消费

```typescript
// src/hooks/useAIChat.ts
export function useAIChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);

  const sendMessage = async (content: string, agentId?: number) => {
    setIsStreaming(true);

    const newMessages = [...messages, { role: "user" as const, content }];
    setMessages(newMessages);

    const response = await fetch("/api/trpc/ai.chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agentId,
        messages: newMessages,
      }),
      credentials: "include",
    });

    if (!response.ok) {
      setIsStreaming(false);
      throw new Error("AI request failed");
    }

    const reader = response.body?.getReader();
    if (!reader) {
      setIsStreaming(false);
      throw new Error("No response stream");
    }

    const decoder = new TextDecoder();
    let assistantContent = "";

    // 添加空的 assistant 消息
    setMessages([...newMessages, { role: "assistant", content: "" }]);

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        // 假设后端返回 JSON Lines
        for (const line of chunk.split("\n").filter(Boolean)) {
          try {
            const data = JSON.parse(line);
            assistantContent += data.content;

            // 更新最后一条消息
            setMessages(prev => [
              ...prev.slice(0, -1),
              { role: "assistant", content: assistantContent },
            ]);
          } catch {
            // 忽略解析错误
          }
        }
      }
    } finally {
      reader.releaseLock();
      setIsStreaming(false);
    }

    return assistantContent;
  };

  return { messages, sendMessage, isStreaming };
}
```

## 可移植性保证

| 运行时                 | 兼容性  | 说明                                     |
| ---------------------- | ------- | ---------------------------------------- |
| **Node.js 18+**        | ✅ 原生 | fetch, ReadableStream, Web Crypto 都内置 |
| **Cloudflare Workers** | ✅ 原生 | 同样的 API                               |
| **Deno**               | ✅ 原生 | 同样的 API                               |
| **Bun**                | ✅ 原生 | 同样的 API                               |

**零依赖**：不依赖 `node:stream`、`ws`、`eventsource` 等运行时特有模块。

## 文件结构

```
api/
├── ai/
│   ├── types.ts          # 统一类型定义
│   ├── factory.ts        # Provider 工厂
│   ├── providers/
│   │   ├── deepseek.ts   # DeepSeek 适配
│   │   ├── openai.ts     # OpenAI 适配
│   │   ├── anthropic.ts  # Anthropic 适配
│   │   └── ollama.ts     # Ollama 本地模型
│   └── router.ts         # tRPC 路由
├── queries/
│   └── ai-config.ts      # AI 配置 CRUD + 加解密
```

## 新增数据库表

```typescript
// db/schema.ts 新增
export const aiConfigs = mysqlTable("ai_configs", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  provider: varchar("provider", { length: 40 }).notNull(), // deepseek/openai/ollama
  encryptedApiKey: text("encryptedApiKey").notNull(),
  model: varchar("model", { length: 100 }).notNull(),
  temperature: varchar("temperature", { length: 10 }).default("0.7"),
  systemPrompt: text("systemPrompt"),
  baseUrl: varchar("baseUrl", { length: 255 }), // Ollama 等自定义地址
  isDefault: mysqlEnum("isDefault", ["true", "false"])
    .default("false")
    .notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export const agentAssignments = mysqlTable("agent_assignments", {
  id: serial("id").primaryKey(),
  agentId: bigint("agentId", { mode: "number", unsigned: true }).notNull(),
  topicId: bigint("topicId", { mode: "number", unsigned: true }).notNull(),
  side: mysqlEnum("side", ["thesis", "antithesis", "synthesis"]).notNull(),
  isActive: mysqlEnum("isActive", ["true", "false"]).default("true").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});
```

## 关键决策

1. **Web Streams API**：使用 `ReadableStream` + `fetch`，所有现代运行时原生支持
2. **AES-GCM 加密**：Web Crypto API，同样原生支持
3. **OpenAI 兼容格式**：DeepSeek、OpenAI 等主流都兼容，减少适配工作量
4. **Provider 注册表**：新增模型只需实现统一接口，注册到 factory 即可

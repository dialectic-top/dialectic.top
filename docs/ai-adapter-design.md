# AI Provider Adapter 架构

> 实现见 `api/ai/`（types / factory / providers / router）。本文只记录架构原则与关键决策，不复述实现细节。

## 核心原则

**可移植性**：AI 引擎必须能在 Node.js、Cloudflare Workers、Deno、Bun 等任何运行时运行，不依赖特定运行时的 API。

## 架构分层

```
┌─────────────────────────────────────────┐
│           用户配置层 (User Config)        │
│  - 选择 Provider (deepseek/openai/ollama) │
│  - 填写 API Key（用户自己的 Key，BYOK）    │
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
│         Unified API (createChatStream)  │
└─────────────────────────────────────────┘
                    │
                    ▼
┌─────────────────────────────────────────┐
│         运行时抽象层 (Runtime)            │
│  fetch + ReadableStream（各运行时原生）   │
└─────────────────────────────────────────┘
```

**零运行时依赖**：Web Streams API（`ReadableStream`）+ Web Crypto API（AES-GCM）+ `fetch`，所有现代运行时原生支持；不依赖 `node:stream`、`ws`、`eventsource` 等特有模块。

## 关键决策

1. **BYOK**：用户自配 API Key，平台不托管 AI 服务——用户控制成本与模型选择
2. **OpenAI 兼容格式**：DeepSeek 等主流 provider 均兼容，新增 provider 只需实现统一接口并注册到 factory
3. **API Key 存储**：数据库 AES-GCM 加密（APP_SECRET 做密钥，iv 随机，base64(iv + 密文)），密钥不落日志
4. **流式输出**：`ReadableStream` 增量下发，前端 `getReader()` 消费
5. **成本审计**：平台侧记录 token 用量，防失控

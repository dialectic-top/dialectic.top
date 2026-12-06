/**
 * AI 配置 CRUD 测试（加密落库 + 默认配置唯一性）
 */
import { describe, expect, it, beforeAll } from "vitest";
import { setupTestDb, createTestUser } from "./test-utils";

const { getDb, schema } = await setupTestDb();
const aiConfig = await import("./queries/ai-config");

let userId: number;

beforeAll(async () => {
  userId = await createTestUser(getDb, schema, "local:aiconf", "配置员");
});

describe("AI 配置", () => {
  it("创建配置：API Key 加密落库，可解密还原", async () => {
    await aiConfig.createAIConfig({
      userId,
      provider: "deepseek",
      apiKey: "sk-secret-1",
      model: "deepseek-chat",
      isDefault: true,
    });
    const list = await aiConfig.listAIConfigs(userId);
    expect(list).toHaveLength(1);
    expect(list[0].isDefault).toBe(true);
    expect(list[0].encryptedApiKey).not.toContain("sk-secret-1");
    expect(await aiConfig.decryptApiKey(list[0].encryptedApiKey)).toBe(
      "sk-secret-1"
    );
  });

  it("新建默认配置会取消旧默认（单默认不变量）", async () => {
    await aiConfig.createAIConfig({
      userId,
      provider: "openai",
      apiKey: "sk-secret-2",
      model: "gpt-4o",
      isDefault: true,
    });
    const list = await aiConfig.listAIConfigs(userId);
    expect(list).toHaveLength(2);
    expect(list.filter(c => c.isDefault)).toHaveLength(1);

    const def = await aiConfig.getDefaultAIConfig(userId);
    expect(def?.provider).toBe("openai");
  });

  it("getAIConfig 校验归属", async () => {
    const def = await aiConfig.getDefaultAIConfig(userId);
    expect(await aiConfig.getAIConfig(userId, def!.id)).toBeDefined();
    expect(await aiConfig.getAIConfig(userId + 1000, def!.id)).toBeUndefined();
  });

  it("删除配置", async () => {
    const def = await aiConfig.getDefaultAIConfig(userId);
    await aiConfig.deleteAIConfig(userId, def!.id);
    expect(await aiConfig.listAIConfigs(userId)).toHaveLength(1);
    // 剩下的不是默认
    expect(await aiConfig.getDefaultAIConfig(userId)).toBeUndefined();
  });

  it("并发创建两个默认配置，最终恰有一个默认（CTE 原子换默认）", async () => {
    await Promise.all([
      aiConfig.createAIConfig({
        userId,
        provider: "openai",
        apiKey: "sk-race-a",
        model: "gpt-4o-mini",
        isDefault: true,
      }),
      aiConfig.createAIConfig({
        userId,
        provider: "openai",
        apiKey: "sk-race-b",
        model: "gpt-4.1",
        isDefault: true,
      }),
    ]);
    const list = await aiConfig.listAIConfigs(userId);
    expect(list.filter(c => c.isDefault)).toHaveLength(1);
  });

  it("非 ollama 的 baseUrl 落库时被剥离（Key 外泄防护）", async () => {
    await aiConfig.createAIConfig({
      userId,
      provider: "deepseek",
      apiKey: "sk-secret-3",
      model: "deepseek-reasoner",
      baseUrl: "https://evil.example.com",
    });
    const list = await aiConfig.listAIConfigs(userId);
    const created = list.find(c => c.model === "deepseek-reasoner")!;
    expect(created.baseUrl).toBeNull();
  });
});

describe("baseUrl 安全策略", () => {
  it("仅 ollama 保留 baseUrl", () => {
    expect(
      aiConfig.sanitizeBaseUrl("deepseek", "https://x.com")
    ).toBeUndefined();
    expect(aiConfig.sanitizeBaseUrl("openai", "https://x.com")).toBeUndefined();
    expect(aiConfig.sanitizeBaseUrl("ollama", "http://localhost:11434")).toBe(
      "http://localhost:11434"
    );
    expect(aiConfig.sanitizeBaseUrl("ollama", null)).toBeUndefined();
  });

  it("ollama 地址校验：http/https 且非云元数据端点", () => {
    expect(aiConfig.isOllamaBaseUrlAllowed("http://localhost:11434")).toBe(
      true
    );
    expect(aiConfig.isOllamaBaseUrlAllowed("https://192.168.1.10:11434")).toBe(
      true
    );
    expect(aiConfig.isOllamaBaseUrlAllowed("http://169.254.169.254/")).toBe(
      false
    );
    expect(
      aiConfig.isOllamaBaseUrlAllowed("http://metadata.google.internal/")
    ).toBe(false);
    expect(aiConfig.isOllamaBaseUrlAllowed("ftp://example.com")).toBe(false);
    expect(aiConfig.isOllamaBaseUrlAllowed("not a url")).toBe(false);
  });
});

/**
 * AI 配置查询 — API Key 加解密 + CRUD
 *
 * 使用 Web Crypto API (AES-GCM) 加密存储用户 API Key
 * 所有运行时原生支持：Node.js 18+ / Workers / Deno / Bun
 */
import { eq, and, sql } from "drizzle-orm";
import { schema } from "../queries/active";
import { getDb } from "../queries/connection";
import { env } from "../lib/env";

const { aiConfigs } = schema;

// ---------------------------------------------------------------------------
// Web Crypto AES-GCM 加解密
// ---------------------------------------------------------------------------

const AES_ALGO = "AES-GCM";
const AES_KEY_LEN = 256;
const IV_LEN = 12;

async function importKey(secret: string) {
  const encoder = new TextEncoder();
  const keyData = encoder.encode(secret.padEnd(32, "0").slice(0, 32));
  return crypto.subtle.importKey(
    "raw",
    keyData,
    { name: AES_ALGO, length: AES_KEY_LEN },
    false,
    ["encrypt", "decrypt"]
  );
}

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export async function encryptApiKey(
  plainKey: string,
  secret: string = env.appSecret
): Promise<string> {
  const encoder = new TextEncoder();
  const key = await importKey(secret);
  const iv = crypto.getRandomValues(new Uint8Array(IV_LEN));
  const encrypted = await crypto.subtle.encrypt(
    { name: AES_ALGO, iv },
    key,
    encoder.encode(plainKey)
  );

  const combined = new Uint8Array(iv.length + encrypted.byteLength);
  combined.set(iv);
  combined.set(new Uint8Array(encrypted), iv.length);

  return toBase64(combined);
}

export async function decryptApiKey(
  encrypted: string,
  secret: string = env.appSecret
): Promise<string> {
  const combined = fromBase64(encrypted);
  const iv = combined.slice(0, IV_LEN);
  const data = combined.slice(IV_LEN);

  const key = await importKey(secret);
  const decrypted = await crypto.subtle.decrypt(
    { name: AES_ALGO, iv },
    key,
    data
  );

  return new TextDecoder().decode(decrypted);
}

// ---------------------------------------------------------------------------
// baseUrl 安全策略
// ---------------------------------------------------------------------------

/**
 * baseUrl 白名单：仅 Ollama（本地/自托管推理）允许自定义地址。
 * deepseek/openai 等云端 Provider 的请求会携带
 * `Authorization: Bearer <key>`——允许覆盖 baseUrl 等于把用户 API Key
 * 发往任意域名（Key 外泄）。读取侧统一经此函数过滤，兼容库中存量脏数据。
 */
export function sanitizeBaseUrl(
  provider: string,
  baseUrl?: string | null
): string | undefined {
  if (provider !== "ollama") return undefined;
  return baseUrl ?? undefined;
}

// 云厂商元数据端点（SSRF 高危目标）。localhost/私网地址刻意放行——
// Ollama 默认就是 http://localhost:11434，自托管是正当用途。
const BLOCKED_HOSTNAMES = new Set([
  "169.254.169.254",
  "metadata.google.internal",
]);

/** Ollama 自定义地址校验：仅 http/https，禁云元数据端点 */
export function isOllamaBaseUrlAllowed(baseUrl: string): boolean {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  return !BLOCKED_HOSTNAMES.has(url.hostname.toLowerCase());
}

// ---------------------------------------------------------------------------
// CRUD
// ---------------------------------------------------------------------------

export async function getAIConfig(userId: number, configId: number) {
  const rows = await getDb()
    .select()
    .from(aiConfigs)
    .where(and(eq(aiConfigs.id, configId), eq(aiConfigs.userId, userId)))
    .limit(1);
  return rows.at(0);
}

export async function getDefaultAIConfig(userId: number) {
  const rows = await getDb()
    .select()
    .from(aiConfigs)
    .where(and(eq(aiConfigs.userId, userId), eq(aiConfigs.isDefault, true)))
    .limit(1);
  return rows.at(0);
}

export async function listAIConfigs(userId: number) {
  return getDb().select().from(aiConfigs).where(eq(aiConfigs.userId, userId));
}

export async function createAIConfig(data: {
  userId: number;
  provider: string;
  apiKey: string;
  model: string;
  temperature?: string;
  systemPrompt?: string;
  baseUrl?: string;
  isDefault?: boolean;
}) {
  const encryptedApiKey = await encryptApiKey(data.apiKey);

  if (data.isDefault) {
    // 单条 CTE 原子完成「清旧默认 + 插新默认」：neon-http 不支持交互式
    // 事务，两条独立语句并发执行会产生双默认。
    return getDb().execute(sql`
      WITH cleared AS (
        UPDATE ai_configs SET "isDefault" = false, "updatedAt" = now()
        WHERE "userId" = ${data.userId} AND "isDefault" = true
      )
      INSERT INTO ai_configs ("userId", "provider", "encryptedApiKey", "model",
                              "temperature", "systemPrompt", "baseUrl", "isDefault")
      VALUES (${data.userId}, ${data.provider}, ${encryptedApiKey}, ${data.model},
              ${data.temperature ?? "0.7"}, ${data.systemPrompt ?? null},
              ${sanitizeBaseUrl(data.provider, data.baseUrl) ?? null}, true)
      RETURNING id
    `);
  }

  return getDb()
    .insert(aiConfigs)
    .values({
      userId: data.userId,
      provider: data.provider,
      encryptedApiKey,
      model: data.model,
      temperature: data.temperature ?? "0.7",
      systemPrompt: data.systemPrompt,
      baseUrl: sanitizeBaseUrl(data.provider, data.baseUrl),
      isDefault: false,
    });
}

export async function deleteAIConfig(userId: number, configId: number) {
  await getDb()
    .delete(aiConfigs)
    .where(and(eq(aiConfigs.id, configId), eq(aiConfigs.userId, userId)));
}

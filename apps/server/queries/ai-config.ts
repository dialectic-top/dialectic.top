/**
 * AI 配置查询 — API Key 加解密 + CRUD
 *
 * 使用 Web Crypto API (AES-GCM) 加密存储用户 API Key
 * 所有运行时原生支持：Node.js 18+ / Workers / Deno / Bun
 */
import { eq, and } from "drizzle-orm";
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
    .where(and(eq(aiConfigs.userId, userId), eq(aiConfigs.isDefault, "true")))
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

  // 如果设为默认，先取消其他默认
  if (data.isDefault) {
    await getDb()
      .update(aiConfigs)
      .set({ isDefault: "false" })
      .where(eq(aiConfigs.userId, data.userId));
  }

  const result = await getDb()
    .insert(aiConfigs)
    .values({
      userId: data.userId,
      provider: data.provider,
      encryptedApiKey,
      model: data.model,
      temperature: data.temperature ?? "0.7",
      systemPrompt: data.systemPrompt,
      baseUrl: data.baseUrl,
      isDefault: data.isDefault ? "true" : "false",
    });

  return result;
}

export async function deleteAIConfig(userId: number, configId: number) {
  await getDb()
    .delete(aiConfigs)
    .where(and(eq(aiConfigs.id, configId), eq(aiConfigs.userId, userId)));
}

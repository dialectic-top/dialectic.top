import { describe, expect, it } from "vitest";
import { decryptApiKey, encryptApiKey } from "./queries/ai-config";

const SECRET = "vitest-app-secret";

describe("API Key AES-GCM 加解密", () => {
  it("加密后可解密还原", async () => {
    const encrypted = await encryptApiKey("sk-test-123456", SECRET);
    expect(encrypted).not.toContain("sk-test-123456");
    expect(await decryptApiKey(encrypted, SECRET)).toBe("sk-test-123456");
  });

  it("同一明文每次加密结果不同（随机 IV）", async () => {
    const a = await encryptApiKey("sk-same", SECRET);
    const b = await encryptApiKey("sk-same", SECRET);
    expect(a).not.toBe(b);
  });

  it("错误的密钥无法解密", async () => {
    const encrypted = await encryptApiKey("sk-test", SECRET);
    await expect(decryptApiKey(encrypted, "wrong-secret")).rejects.toThrow();
  });

  it("密文被篡改时解密失败（GCM 完整性校验）", async () => {
    const encrypted = await encryptApiKey("sk-test", SECRET);
    const bytes = Buffer.from(encrypted, "base64");
    bytes[bytes.length - 1] ^= 0xff;
    await expect(
      decryptApiKey(bytes.toString("base64"), SECRET)
    ).rejects.toThrow();
  });
});

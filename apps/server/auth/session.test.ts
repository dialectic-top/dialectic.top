import { beforeAll, describe, expect, it } from "vitest";

beforeAll(() => {
  process.env.APP_SECRET = "vitest-secret";
  process.env.APP_ID = "vitest-app";
});

const { signSessionToken, verifySessionToken } = await import("./session");

describe("session JWT", () => {
  it("签发后可校验并还原 payload", async () => {
    const token = await signSessionToken({
      unionId: "local:alice",
      clientId: "vitest-app",
    });
    const payload = await verifySessionToken(token);
    expect(payload).toEqual({
      unionId: "local:alice",
      clientId: "vitest-app",
    });
  });

  it("拒绝空 token 与垃圾 token", async () => {
    expect(await verifySessionToken("")).toBeNull();
    expect(await verifySessionToken("not-a-jwt")).toBeNull();
  });

  it("拒绝用其他密钥签发的 token", async () => {
    const token = await signSessionToken({
      unionId: "local:alice",
      clientId: "vitest-app",
    });
    process.env.APP_SECRET = "another-secret";
    try {
      expect(await verifySessionToken(token)).toBeNull();
    } finally {
      process.env.APP_SECRET = "vitest-secret";
    }
  });

  it("拒绝缺少必要字段的 payload", async () => {
    const jose = await import("jose");
    const secret = new TextEncoder().encode("vitest-secret");
    const token = await new jose.SignJWT({ foo: "bar" })
      .setProtectedHeader({ alg: "HS256" })
      .sign(secret);
    expect(await verifySessionToken(token)).toBeNull();
  });
});

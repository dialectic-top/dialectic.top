import { describe, expect, it } from "vitest";
import {
  hashPassword,
  verifyPassword,
  localUnionId,
  USERNAME_PATTERN,
} from "./local-auth";

describe("PBKDF2 口令散列", () => {
  it("hash 后可校验通过", async () => {
    const stored = await hashPassword("correct horse battery staple");
    expect(stored.startsWith("pbkdf2:100000:")).toBe(true);
    expect(await verifyPassword("correct horse battery staple", stored)).toBe(
      true
    );
  });

  it("错误口令校验失败", async () => {
    const stored = await hashPassword("right-password");
    expect(await verifyPassword("wrong-password", stored)).toBe(false);
  });

  it("每次 hash 使用随机盐（同口令不同散列）", async () => {
    const a = await hashPassword("same-password");
    const b = await hashPassword("same-password");
    expect(a).not.toBe(b);
  });

  it("格式非法的存储值直接判失败", async () => {
    expect(await verifyPassword("x", "garbage")).toBe(false);
    expect(await verifyPassword("x", "pbkdf2:::")).toBe(false);
    expect(await verifyPassword("x", "bcrypt:10:aa:bb")).toBe(false);
    expect(await verifyPassword("x", "pbkdf2:-5:aa:bb")).toBe(false);
  });
});

describe("本地账号辅助函数", () => {
  it("localUnionId 统一小写", () => {
    expect(localUnionId("Alice")).toBe("local:alice");
  });

  it("用户名格式校验", () => {
    expect(USERNAME_PATTERN.test("alice_01")).toBe(true);
    expect(USERNAME_PATTERN.test("ab")).toBe(false);
    expect(USERNAME_PATTERN.test("has space")).toBe(false);
    expect(USERNAME_PATTERN.test("中文名")).toBe(false);
  });
});

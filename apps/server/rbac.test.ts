/**
 * RBAC 能力矩阵测试（packages/contracts/rbac 纯函数）
 */
import { describe, expect, it } from "vitest";
import {
  Capabilities,
  RoleCapabilities,
  UserRoles,
  roleHasCapability,
} from "@dialectic/contracts/rbac";

describe("能力矩阵", () => {
  it("user 无任何能力", () => {
    for (const cap of Capabilities) {
      expect(roleHasCapability("user", cap)).toBe(false);
    }
  });

  it("moderator 只有内容治理能力", () => {
    expect(roleHasCapability("moderator", "reports.view")).toBe(true);
    expect(roleHasCapability("moderator", "reports.resolve")).toBe(true);
    expect(roleHasCapability("moderator", "content.remove")).toBe(true);
    expect(roleHasCapability("moderator", "users.list")).toBe(false);
    expect(roleHasCapability("moderator", "users.setRole")).toBe(false);
    expect(roleHasCapability("moderator", "audit.view")).toBe(false);
  });

  it("admin 拥有全部能力", () => {
    for (const cap of Capabilities) {
      expect(roleHasCapability("admin", cap)).toBe(true);
    }
  });

  it("未知角色一律拒绝", () => {
    expect(roleHasCapability("superuser", "reports.view")).toBe(false);
    expect(roleHasCapability("", "reports.view")).toBe(false);
  });

  it("矩阵扁平显式：每个角色都列全集，且能力名无重复", () => {
    expect(Object.keys(RoleCapabilities).sort()).toEqual([...UserRoles].sort());
    for (const role of UserRoles) {
      const caps = RoleCapabilities[role];
      expect(new Set(caps).size).toBe(caps.length);
      for (const cap of caps) {
        expect(Capabilities).toContain(cap);
      }
    }
  });
});

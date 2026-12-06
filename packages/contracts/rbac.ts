/**
 * 权限与角色（RBAC）契约 — 前后端共享的能力矩阵真源。
 *
 * 设计见 docs/rbac-design.md：能力是门禁判定单位，角色是能力的命名集合；
 * 矩阵显式扁平列出（不继承），可读性优先。服务端用 roleHasCapability 做
 * 过程门禁，前端仅用它做入口展示裁剪——真正授权永远在服务端。
 */

export const UserRoles = ["user", "moderator", "admin"] as const;
export type UserRole = (typeof UserRoles)[number];

export const Capabilities = [
  "reports.view",
  "reports.resolve",
  "content.remove",
  "topics.lock",
  "users.list",
  "users.setRole",
  "users.setQuota",
  "users.mute",
  "users.ban",
  "audit.view",
] as const;
export type Capability = (typeof Capabilities)[number];

/** 角色 → 能力全集（显式扁平，不做继承） */
export const RoleCapabilities = {
  user: [],
  moderator: [
    "reports.view",
    "reports.resolve",
    "content.remove",
    "topics.lock",
  ],
  admin: [
    "reports.view",
    "reports.resolve",
    "content.remove",
    "topics.lock",
    "users.list",
    "users.setRole",
    "users.setQuota",
    "users.mute",
    "users.ban",
    "audit.view",
  ],
} as const satisfies Record<UserRole, readonly Capability[]>;

export function roleHasCapability(
  role: string,
  capability: Capability
): boolean {
  const caps = RoleCapabilities[role as UserRole];
  if (!caps) return false;
  return (caps as readonly Capability[]).includes(capability);
}

// ---------------------------------------------------------------------------
// 空间角色（docs/space-model-design.md §三）
// 全局角色管站点、空间角色管场地；能力名复用全局，语义收窄到本空间。
// ---------------------------------------------------------------------------

export const SpaceRoles = ["owner", "moderator", "member"] as const;
export type SpaceRole = (typeof SpaceRoles)[number];

/** 空间级能力（内容治理复用全局能力名；space.manage 为空间特有） */
export const SpaceCapabilities = [
  "reports.view",
  "reports.resolve",
  "content.remove",
  "topics.lock",
  "space.manage",
] as const;
export type SpaceCapability = (typeof SpaceCapabilities)[number];

export const SpaceRoleCapabilities = {
  member: [],
  moderator: [
    "reports.view",
    "reports.resolve",
    "content.remove",
    "topics.lock",
  ],
  owner: [
    "reports.view",
    "reports.resolve",
    "content.remove",
    "topics.lock",
    "space.manage",
  ],
} as const satisfies Record<SpaceRole, readonly SpaceCapability[]>;

export function spaceRoleHasCapability(
  role: string | null | undefined,
  capability: SpaceCapability
): boolean {
  if (!role) return false;
  const caps = SpaceRoleCapabilities[role as SpaceRole];
  if (!caps) return false;
  return (caps as readonly SpaceCapability[]).includes(capability);
}

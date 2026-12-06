/**
 * 空间查询层（docs/space-model-design.md）
 *
 * S1：CRUD + 密码门准入 + 空间角色。双层权限：全局能力（全站有效）∪
 * 空间能力（本空间）——空间能力校验在本层（依赖 spaceId，不能纯中间件）。
 * accessPasswordHash 永不出本层（DTO 不含，验证单独取）。
 */
import { and, eq, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import {
  roleHasCapability,
  spaceRoleHasCapability,
  type SpaceRole,
} from "@dialectic/contracts/rbac";
import { schema } from "./active";
import { getDb } from "./connection";
import { rowsOf } from "./db";
import { hashPassword, verifyPassword } from "../auth/local-auth";

const { spaces, spaceMembers, users } = schema;

/** 聚合视图条件：只含公开空间的议题。密码空间不进 Home/feed 聚合，
 *  否则内容从列表摘要泄露（设计文档 §二）。使用时需已 join spaces。 */
export const publicSpaceOnly = eq(schema.spaces.visibility, "public");

/** 默认空间「广场」（迁移 0008 回填） */
export const AGORA_SPACE_ID = 1;

/** 公开 DTO：绝不含 accessPasswordHash */
type SpaceDTO = {
  id: number;
  slug: string;
  name: string;
  description: string | null;
  visibility: "public" | "password";
  ownerId: number | null;
  createdAt: Date;
};

const spaceColumns = {
  id: spaces.id,
  slug: spaces.slug,
  name: spaces.name,
  description: spaces.description,
  visibility: spaces.visibility,
  ownerId: spaces.ownerId,
  createdAt: spaces.createdAt,
} as const;

export async function listPublicSpaces(): Promise<SpaceDTO[]> {
  return getDb()
    .select(spaceColumns)
    .from(spaces)
    .where(eq(spaces.visibility, "public"))
    .orderBy(spaces.id);
}

export async function getSpaceBySlug(
  slug: string
): Promise<SpaceDTO | undefined> {
  return getDb()
    .select(spaceColumns)
    .from(spaces)
    .where(eq(spaces.slug, slug))
    .limit(1)
    .then(rows => rows.at(0));
}

export async function getSpaceById(id: number): Promise<SpaceDTO | undefined> {
  return getDb()
    .select(spaceColumns)
    .from(spaces)
    .where(eq(spaces.id, id))
    .limit(1)
    .then(rows => rows.at(0));
}

/** 本层内部用：取哈希做密码验证，不回传 */
async function getPasswordHash(spaceId: number) {
  const row = await getDb()
    .select({ hash: spaces.accessPasswordHash })
    .from(spaces)
    .where(eq(spaces.id, spaceId))
    .limit(1)
    .then(rows => rows.at(0));
  return row?.hash ?? null;
}

// ---------------------------------------------------------------------------
// 成员与准入
// ---------------------------------------------------------------------------

export async function resolveSpaceRole(
  spaceId: number,
  userId: number
): Promise<SpaceRole | null> {
  const row = await getDb()
    .select({ role: spaceMembers.role })
    .from(spaceMembers)
    .where(
      and(eq(spaceMembers.spaceId, spaceId), eq(spaceMembers.userId, userId))
    )
    .limit(1)
    .then(rows => rows.at(0));
  return row?.role ?? null;
}

/**
 * 准入校验：公开空间直接放行；密码空间要求 member 行，
 * 全局 moderator+（reports.view）因治理需要可进入任何空间。
 * 失败抛 NOT_FOUND——不泄露空间存在性。
 */
export async function assertSpaceAccess(
  space: Pick<SpaceDTO, "id" | "visibility">,
  user: { id: number; role: string } | null | undefined
): Promise<void> {
  if (space.visibility === "public") return;
  if (user) {
    if (await resolveSpaceRole(space.id, user.id)) return;
    if (roleHasCapability(user.role, "reports.view")) return;
  }
  throw new TRPCError({ code: "NOT_FOUND", message: "Space not found" });
}

/** 空间管理门禁：全局 admin（users.setRole）或本空间 space.manage */
export async function assertSpaceManage(
  space: SpaceDTO,
  user: { id: number; role: string }
): Promise<void> {
  if (roleHasCapability(user.role, "users.setRole")) return;
  const role = await resolveSpaceRole(space.id, user.id);
  if (spaceRoleHasCapability(role, "space.manage")) return;
  throw new TRPCError({
    code: "FORBIDDEN",
    message: "Insufficient space role",
  });
}

/**
 * 密码门准入：验证密码（一次性门票）→ 写入 member 行（幂等）。
 * 之后凭 member 行永久免密；踢人 = 删 member 行。
 */
export async function joinSpaceWithPassword(data: {
  spaceId: number;
  userId: number;
  password: string;
}): Promise<{ joined: boolean }> {
  const hash = await getPasswordHash(data.spaceId);
  if (!hash || !(await verifyPassword(data.password, hash))) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Wrong password" });
  }
  await getDb()
    .insert(spaceMembers)
    .values({ spaceId: data.spaceId, userId: data.userId, role: "member" })
    .onConflictDoNothing({
      target: [spaceMembers.spaceId, spaceMembers.userId],
    });
  return { joined: true };
}

export async function listMembers(spaceId: number) {
  return getDb()
    .select({
      userId: spaceMembers.userId,
      role: spaceMembers.role,
      createdAt: spaceMembers.createdAt,
      name: users.name,
      avatar: users.avatar,
    })
    .from(spaceMembers)
    .innerJoin(users, eq(spaceMembers.userId, users.id))
    .where(eq(spaceMembers.spaceId, spaceId))
    .orderBy(spaceMembers.id);
}

// ---------------------------------------------------------------------------
// 创建与设置
// ---------------------------------------------------------------------------

/**
 * 创建空间 + owner 成员行（单条 CTE 原子写；neon-http 不支持交互式事务）。
 */
export async function createSpace(data: {
  slug: string;
  name: string;
  description?: string;
  ownerId: number;
  password?: string;
}): Promise<SpaceDTO> {
  const hash = data.password ? await hashPassword(data.password) : null;
  const result = await getDb().execute(sql`
    WITH s AS (
      INSERT INTO spaces (slug, name, description, visibility,
                          "accessPasswordHash", "ownerId")
      VALUES (${data.slug}, ${data.name}, ${data.description ?? null},
              ${hash ? "password" : "public"}, ${hash}, ${data.ownerId})
      RETURNING id
    )
    INSERT INTO space_members ("spaceId", "userId", role)
    SELECT id, ${data.ownerId}, 'owner' FROM s
    RETURNING "spaceId" AS id
  `);
  const id = Number(rowsOf(result)[0]?.id);
  const space = await getSpaceById(id);
  if (!space) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Failed to create space",
    });
  }
  return space;
}

export async function updateSpace(data: {
  spaceId: number;
  name?: string;
  description?: string | null;
  /** 传入即重置密码；null 表示移除密码门（转公开）；undefined 不动 */
  password?: string | null;
}) {
  const patch: Record<string, unknown> = {};
  if (data.name !== undefined) patch.name = data.name;
  if (data.description !== undefined) patch.description = data.description;
  if (data.password !== undefined) {
    if (data.password === null) {
      patch.visibility = "public";
      patch.accessPasswordHash = null;
    } else {
      patch.visibility = "password";
      patch.accessPasswordHash = await hashPassword(data.password);
    }
  }
  if (Object.keys(patch).length === 0) return;
  await getDb().update(spaces).set(patch).where(eq(spaces.id, data.spaceId));
}

/**
 * 任免空间角色（member ↔ moderator）。约束（设计文档 §三）：
 * 不能改自己；空间 owner 的行不可被任何人变更；不设 owner（转让不做）。
 * 调用方的 space.manage 门禁在路由层（assertSpaceManage）。
 */
export async function setMemberRole(data: {
  spaceId: number;
  actorUserId: number;
  targetUserId: number;
  role: "member" | "moderator";
}) {
  const target = await getDb()
    .select()
    .from(spaceMembers)
    .where(
      and(
        eq(spaceMembers.spaceId, data.spaceId),
        eq(spaceMembers.userId, data.targetUserId)
      )
    )
    .limit(1)
    .then(rows => rows.at(0));

  if (!target) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Member not found" });
  }
  if (data.targetUserId === data.actorUserId) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Cannot change your own space role",
    });
  }
  if (target.role === "owner") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "The space owner cannot be changed",
    });
  }
  if (target.role === data.role) {
    return { userId: target.userId, role: target.role }; // 幂等
  }
  await getDb()
    .update(spaceMembers)
    .set({ role: data.role })
    .where(eq(spaceMembers.id, target.id));
  return { userId: target.userId, role: data.role };
}

/** 移除成员（踢人 = 删 member 行，密码空间下即收回准入） */
export async function removeMember(spaceId: number, userId: number) {
  await getDb()
    .delete(spaceMembers)
    .where(
      and(eq(spaceMembers.spaceId, spaceId), eq(spaceMembers.userId, userId))
    );
}

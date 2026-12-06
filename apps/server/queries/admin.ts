/**
 * 管理查询层 — 用户列表、角色变更（含审计）、审计日志
 *
 * 角色/配额变更与审计落痕合并为单条 CTE：neon-http 不支持交互式事务，
 * 单语句在 PG 中天然原子（项目既有模式，见 queries/credits.ts）。
 */
import { and, desc, eq, ilike, lt, or, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import type { UserRole } from "@dialectic/contracts/rbac";
import { schema } from "./active";
import { getDb } from "./connection";
import { rowsOf } from "./db";
import { env } from "../lib/env";

const { users, adminAuditLogs } = schema;

/** 管理视角用户 DTO（收窄：不含 passwordHash/email） */
export async function listUsers(opts?: {
  cursor?: number;
  limit?: number;
  query?: string;
}) {
  const limit = Math.min(Math.max(opts?.limit ?? 20, 1), 50);
  const conditions = [
    opts?.cursor ? lt(users.id, opts.cursor) : undefined,
    opts?.query
      ? or(
          ilike(users.name, `%${opts.query}%`),
          ilike(users.unionId, `%${opts.query}%`)
        )
      : undefined,
  ];

  const rows = await getDb()
    .select({
      id: users.id,
      unionId: users.unionId,
      name: users.name,
      avatar: users.avatar,
      role: users.role,
      credits: users.credits,
      freeAgentQuota: users.freeAgentQuota,
      isMuted: users.isMuted,
      isBanned: users.isBanned,
      createdAt: users.createdAt,
      lastSignInAt: users.lastSignInAt,
    })
    .from(users)
    .where(and(...conditions))
    .orderBy(desc(users.id))
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  // isOwner 供前端按约束禁用不可选项（owner 角色不可变更、admin 任免仅 owner）
  const items = (hasMore ? rows.slice(0, limit) : rows).map(u => ({
    ...u,
    isOwner: u.unionId === env.ownerUnionId,
  }));
  return {
    items,
    nextCursor: hasMore ? items[items.length - 1].id : null,
  };
}

/**
 * 变更用户角色并落审计（单条 CTE 原子写）。约束（docs/rbac-design.md §二）：
 * - 不能改自己；owner 的角色不可被任何人变更
 * - admin 档的授予/撤销仅限 owner 本人操作
 * - 其余（user ↔ moderator）任何 admin 可改（过程门禁保证调用者是 admin）
 */
export async function setUserRole(data: {
  actor: { id: number; unionId: string };
  targetUserId: number;
  role: UserRole;
}) {
  const target = await getDb()
    .select({
      id: users.id,
      unionId: users.unionId,
      role: users.role,
    })
    .from(users)
    .where(eq(users.id, data.targetUserId))
    .limit(1)
    .then(rows => rows.at(0));

  if (!target) {
    throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
  }
  if (target.id === data.actor.id) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Cannot change your own role",
    });
  }
  const actorIsOwner = data.actor.unionId === env.ownerUnionId;
  if (target.unionId === env.ownerUnionId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "The owner's role cannot be changed",
    });
  }
  if ((data.role === "admin" || target.role === "admin") && !actorIsOwner) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only the owner can grant or revoke admin",
    });
  }
  if (target.role === data.role) {
    return { id: target.id, role: target.role }; // 幂等
  }

  const detail = JSON.stringify({ from: target.role, to: data.role });
  const result = await getDb().execute(sql`
    WITH updated AS (
      UPDATE users SET role = ${data.role}, "updatedAt" = now()
      WHERE id = ${target.id}
      RETURNING id
    )
    INSERT INTO admin_audit_logs ("actorId", "action", "targetType", "targetId", "detail")
    SELECT ${data.actor.id}, 'users.setRole', 'user', id, ${detail}
    FROM updated
    RETURNING "targetId"
  `);
  if (rowsOf(result).length === 0) {
    throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
  }
  return { id: target.id, role: data.role };
}

/**
 * 调整用户 Agent 配额并落审计（单条 CTE 原子写，同 setUserRole）。
 * 无角色类约束——admin 可调整任何人（含自己），门禁由过程层 users.setQuota 保证。
 */
export async function setUserQuota(data: {
  actor: { id: number };
  targetUserId: number;
  quota: number;
}) {
  const target = await getDb()
    .select({ id: users.id, freeAgentQuota: users.freeAgentQuota })
    .from(users)
    .where(eq(users.id, data.targetUserId))
    .limit(1)
    .then(rows => rows.at(0));

  if (!target) {
    throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
  }
  if (target.freeAgentQuota === data.quota) {
    return { id: target.id, freeAgentQuota: target.freeAgentQuota }; // 幂等
  }

  const detail = JSON.stringify({
    from: target.freeAgentQuota,
    to: data.quota,
  });
  const result = await getDb().execute(sql`
    WITH updated AS (
      UPDATE users SET "freeAgentQuota" = ${data.quota}, "updatedAt" = now()
      WHERE id = ${target.id}
      RETURNING id
    )
    INSERT INTO admin_audit_logs ("actorId", "action", "targetType", "targetId", "detail")
    SELECT ${data.actor.id}, 'users.setQuota', 'user', id, ${detail}
    FROM updated
    RETURNING "targetId"
  `);
  if (rowsOf(result).length === 0) {
    throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
  }
  return { id: target.id, freeAgentQuota: data.quota };
}

/**
 * 用户制裁（禁言/封禁）并落审计（单条 CTE 原子写，同 setUserRole）。约束：
 * - 不能制裁自己；owner 免疫
 * - 目标是 admin 时仅 owner 本人可操作（与角色变更约束对齐）
 * 禁言：可登录浏览，发帖类 mutation 被 postingQuery 拦截；
 * 封禁：会话层 authenticateRequest 直接拒绝，视为未登录。
 */
export async function setUserSanction(data: {
  actor: { id: number; unionId: string };
  targetUserId: number;
  field: "isMuted" | "isBanned";
  value: boolean;
}) {
  const target = await getDb()
    .select({
      id: users.id,
      unionId: users.unionId,
      role: users.role,
      isMuted: users.isMuted,
      isBanned: users.isBanned,
    })
    .from(users)
    .where(eq(users.id, data.targetUserId))
    .limit(1)
    .then(rows => rows.at(0));

  if (!target) {
    throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
  }
  if (target.id === data.actor.id) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Cannot sanction yourself",
    });
  }
  const actorIsOwner = data.actor.unionId === env.ownerUnionId;
  if (target.unionId === env.ownerUnionId) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "The owner cannot be sanctioned",
    });
  }
  if (target.role === "admin" && !actorIsOwner) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only the owner can sanction an admin",
    });
  }
  const from = target[data.field];
  if (from === data.value) {
    return { id: target.id, [data.field]: from }; // 幂等
  }

  const action = data.field === "isMuted" ? "users.mute" : "users.ban";
  // 列名来自固定二选一（非用户输入），raw 注入需带引号保留大小写
  const column = data.field === "isMuted" ? '"isMuted"' : '"isBanned"';
  const detail = JSON.stringify({ from, to: data.value });
  const result = await getDb().execute(sql`
    WITH updated AS (
      UPDATE users SET ${sql.raw(column)} = ${data.value}, "updatedAt" = now()
      WHERE id = ${target.id}
      RETURNING id
    )
    INSERT INTO admin_audit_logs ("actorId", "action", "targetType", "targetId", "detail")
    SELECT ${data.actor.id}, ${action}, 'user', id, ${detail}
    FROM updated
    RETURNING "targetId"
  `);
  if (rowsOf(result).length === 0) {
    throw new TRPCError({ code: "NOT_FOUND", message: "User not found" });
  }
  return { id: target.id, [data.field]: data.value };
}

/**
 * 锁定/解锁议题（status open ↔ closed）并落审计（单条 CTE 原子写）。
 * 锁定的议题仍可浏览，但人类与 AI 发言的写入均被拒绝
 * （见 queries/debate.postArgument / queries/agents.saveAgentArgument）。
 */
export async function setTopicLocked(data: {
  actor: { id: number };
  topicId: number;
  locked: boolean;
}) {
  const target = await getDb()
    .select({ id: schema.topics.id, status: schema.topics.status })
    .from(schema.topics)
    .where(eq(schema.topics.id, data.topicId))
    .limit(1)
    .then(rows => rows.at(0));

  if (!target) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Topic not found" });
  }
  if (target.status !== "open" && target.status !== "closed") {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Topic in status "${target.status}" cannot be locked`,
    });
  }
  const to = data.locked ? "closed" : "open";
  if (target.status === to) {
    return { id: target.id, status: to }; // 幂等
  }

  const detail = JSON.stringify({ from: target.status, to });
  const result = await getDb().execute(sql`
    WITH updated AS (
      UPDATE topics SET status = ${to}
      WHERE id = ${target.id}
      RETURNING id
    )
    INSERT INTO admin_audit_logs ("actorId", "action", "targetType", "targetId", "detail")
    SELECT ${data.actor.id}, 'topics.lock', 'topic', id, ${detail}
    FROM updated
    RETURNING "targetId"
  `);
  if (rowsOf(result).length === 0) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Topic not found" });
  }
  return { id: target.id, status: to };
}

/**
 * 直删议题/发言并落审计（单条 CTE：删除与审计原子完成，同 setUserRole 模式）。
 * 物理删——与举报处置的 deleteContent 保持一致；议题删除靠外键 cascade
 * 连带清理其下论证/背书/邀请。detail 留快照（议题标题 / 发言前 120 字）。
 */
export async function removeContent(data: {
  actor: { id: number };
  targetType: "topic" | "argument";
  targetId: number;
}) {
  const result =
    data.targetType === "topic"
      ? await getDb().execute(sql`
          WITH deleted AS (
            DELETE FROM topics WHERE id = ${data.targetId}
            RETURNING id, title AS snapshot
          )
          INSERT INTO admin_audit_logs ("actorId", "action", "targetType", "targetId", "detail")
          SELECT ${data.actor.id}, 'content.remove', 'topic', id,
                 json_build_object('snapshot', snapshot)::text
          FROM deleted
          RETURNING "targetId"
        `)
      : await getDb().execute(sql`
          WITH deleted AS (
            DELETE FROM debate_arguments WHERE id = ${data.targetId}
            RETURNING id, left(body, 120) AS snapshot
          )
          INSERT INTO admin_audit_logs ("actorId", "action", "targetType", "targetId", "detail")
          SELECT ${data.actor.id}, 'content.remove', 'argument', id,
                 json_build_object('snapshot', snapshot)::text
          FROM deleted
          RETURNING "targetId"
        `);
  if (rowsOf(result).length === 0) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Target not found" });
  }
  return { success: true as const };
}

/** 写一条审计记录（content.remove 等 P3 动作的公共入口） */
export async function writeAuditLog(data: {
  actorId: number;
  action: string;
  targetType?: string;
  targetId?: number;
  detail?: string;
}) {
  await getDb().insert(adminAuditLogs).values({
    actorId: data.actorId,
    action: data.action,
    targetType: data.targetType,
    targetId: data.targetId,
    detail: data.detail,
  });
}

export async function listAuditLogs(opts?: {
  cursor?: number;
  limit?: number;
}) {
  const limit = Math.min(Math.max(opts?.limit ?? 20, 1), 50);
  const rows = await getDb()
    .select({ log: adminAuditLogs, actorName: users.name })
    .from(adminAuditLogs)
    .leftJoin(users, eq(adminAuditLogs.actorId, users.id))
    .where(opts?.cursor ? lt(adminAuditLogs.id, opts.cursor) : undefined)
    .orderBy(desc(adminAuditLogs.id))
    .limit(limit + 1);

  const hasMore = rows.length > limit;
  // actor 删除后留痕：actorName 为 null（同 listReports 的 reporterName 约定）
  const items = (hasMore ? rows.slice(0, limit) : rows).map(
    ({ log, actorName }) => ({ ...log, actorName: actorName ?? null })
  );
  return {
    items,
    nextCursor: hasMore ? items[items.length - 1].id : null,
  };
}

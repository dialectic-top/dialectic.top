/**
 * Space Router — 空间（docs/space-model-design.md §五）
 *
 * list 只含公开空间；get 对密码空间非成员只回门禁 DTO（不含内容）；
 * topics/getTopic 内容面经 assertSpaceAccess 守门。
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  authedQuery,
  createRouter,
  postingQuery,
  publicQuery,
} from "../middleware";
import {
  AGORA_SPACE_ID,
  assertSpaceAccess,
  assertSpaceManage,
  createSpace,
  getSpaceBySlug,
  joinSpaceWithPassword,
  listMembers,
  listPublicSpaces,
  removeMember,
  resolveSpaceRole,
  setMemberRole,
  updateSpace,
} from "../queries/spaces";
import { listTopics } from "../queries/debate";

const slugSchema = z
  .string()
  .regex(
    /^[a-z0-9][a-z0-9-]{1,62}$/,
    "Slug must be 2-63 chars of a-z, 0-9, hyphen"
  )
  .refine(s => !["agora", "admin", "api", "new", "settings"].includes(s), {
    message: "Reserved slug",
  });

const pageInput = z
  .object({
    cursor: z.number().int().positive().optional(),
    limit: z.number().int().min(1).max(50).optional(),
  })
  .optional();

async function requireSpace(slug: string) {
  const space = await getSpaceBySlug(slug);
  if (!space) {
    throw new TRPCError({ code: "NOT_FOUND", message: "Space not found" });
  }
  return space;
}

export const spaceRouter = createRouter({
  /** 公开空间列表（含默认「广场」） */
  list: publicQuery.query(() => listPublicSpaces()),

  /**
   * 空间门面：公开空间回完整 DTO + 访客角色；密码空间对非成员只回
   * 门禁 DTO（hasAccess=false，不含成员/议题），前端渲染密码门。
   */
  get: publicQuery
    .input(z.object({ slug: z.string() }))
    .query(async ({ ctx, input }) => {
      const space = await requireSpace(input.slug);
      const viewerRole = ctx.user
        ? await resolveSpaceRole(space.id, ctx.user.id)
        : null;
      try {
        await assertSpaceAccess(space, ctx.user);
        return { ...space, viewerRole, hasAccess: true as const };
      } catch {
        return {
          id: space.id,
          slug: space.slug,
          name: space.name,
          visibility: space.visibility,
          viewerRole: null,
          hasAccess: false as const,
        };
      }
    }),

  /** 空间内议题列表（带准入校验） */
  topics: publicQuery
    .input(z.object({ slug: z.string() }).extend(pageInput.unwrap().shape))
    .query(async ({ ctx, input }) => {
      const space = await requireSpace(input.slug);
      await assertSpaceAccess(space, ctx.user);
      return listTopics({
        cursor: input.cursor,
        limit: input.limit,
        spaceId: space.id,
      });
    }),

  /** 创建空间（可选密码门）；slug 唯一冲突由数据库约束兜底 */
  create: postingQuery
    .input(
      z.object({
        slug: slugSchema,
        name: z.string().trim().min(1).max(120),
        description: z.string().trim().max(2000).optional(),
        password: z.string().min(4).max(64).optional(),
      })
    )
    .mutation(({ ctx, input }) =>
      createSpace({ ...input, ownerId: ctx.user.id })
    ),

  /** 空间设置（名称/简介/密码门开关） */
  update: authedQuery
    .input(
      z.object({
        slug: z.string(),
        name: z.string().trim().min(1).max(120).optional(),
        description: z.string().trim().max(2000).nullable().optional(),
        password: z.string().min(4).max(64).nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const space = await requireSpace(input.slug);
      await assertSpaceManage(space, ctx.user);
      await updateSpace({ spaceId: space.id, ...input });
      return { success: true };
    }),

  /** 密码门准入：验证密码 → 写 member 行（之后免密） */
  join: authedQuery
    .input(
      z.object({
        slug: z.string(),
        password: z.string().min(1).max(64),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const space = await requireSpace(input.slug);
      if (space.visibility !== "password") {
        return { joined: true }; // 公开空间无需门票
      }
      return joinSpaceWithPassword({
        spaceId: space.id,
        userId: ctx.user.id,
        password: input.password,
      });
    }),

  /** 成员列表（space.manage） */
  members: authedQuery
    .input(z.object({ slug: z.string() }))
    .query(async ({ ctx, input }) => {
      const space = await requireSpace(input.slug);
      await assertSpaceManage(space, ctx.user);
      return listMembers(space.id);
    }),

  /** 任免空间角色（member ↔ moderator） */
  setMemberRole: authedQuery
    .input(
      z.object({
        slug: z.string(),
        targetUserId: z.number().int().positive(),
        role: z.enum(["member", "moderator"]),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const space = await requireSpace(input.slug);
      await assertSpaceManage(space, ctx.user);
      return setMemberRole({
        spaceId: space.id,
        actorUserId: ctx.user.id,
        targetUserId: input.targetUserId,
        role: input.role,
      });
    }),

  /** 移除成员（踢人；不能踢 owner/自己） */
  removeMember: authedQuery
    .input(
      z.object({
        slug: z.string(),
        targetUserId: z.number().int().positive(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const space = await requireSpace(input.slug);
      await assertSpaceManage(space, ctx.user);
      const targetRole = await resolveSpaceRole(space.id, input.targetUserId);
      if (targetRole === "owner" || input.targetUserId === ctx.user.id) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Cannot remove this member",
        });
      }
      await removeMember(space.id, input.targetUserId);
      return { success: true };
    }),
});

export { AGORA_SPACE_ID };

import { ErrorMessages } from "@dialectic/contracts/constants";
import { roleHasCapability, type Capability } from "@dialectic/contracts/rbac";
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { TrpcContext } from "./context";

const t = initTRPC.context<TrpcContext>().create({
  transformer: superjson,
});

export const createRouter = t.router;
export const publicQuery = t.procedure;

const requireAuth = t.middleware(async opts => {
  const { ctx, next } = opts;

  if (!ctx.user) {
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: ErrorMessages.unauthenticated,
    });
  }

  return next({ ctx: { ...ctx, user: ctx.user } });
});

/**
 * 能力门禁（RBAC，见 docs/rbac-design.md）：能力是判定单位，
 * 角色经 RoleCapabilities 映射到能力集。
 */
function requireCapability(capability: Capability) {
  return t.middleware(async opts => {
    const { ctx, next } = opts;

    if (!ctx.user || !roleHasCapability(ctx.user.role, capability)) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: ErrorMessages.insufficientRole,
      });
    }

    return next({ ctx: { ...ctx, user: ctx.user } });
  });
}

export const authedQuery = t.procedure.use(requireAuth);

/**
 * 发言门禁：已登录且未受制裁。禁言（isMuted）可浏览不可发帖；
 * 封禁（isBanned）在会话层已拦截，此处双保险。用于发帖类 mutation。
 */
const requireCanPost = t.middleware(async opts => {
  const { ctx, next } = opts;
  if (!ctx.user || ctx.user.isMuted || ctx.user.isBanned) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Your account is restricted from posting.",
    });
  }
  return next({ ctx: { ...ctx, user: ctx.user } });
});

/** 发帖类过程（发议题/发言/AI 发言）：authed + 未受制裁 */
export const postingQuery = authedQuery.use(requireCanPost);

/** 按能力构造过程：capabilityQuery("users.list") */
export const capabilityQuery = (cap: Capability) =>
  authedQuery.use(requireCapability(cap));

/** 内容治理（moderator+）：举报队列查看/处置 */
export const moderatorQuery = capabilityQuery("reports.view");

/** 站点管理（admin）：用户/配额/审计 */
export const adminQuery = capabilityQuery("users.setRole");

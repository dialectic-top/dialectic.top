import * as cookie from "cookie";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { Session } from "@dialectic/contracts/constants";
import { getSessionCookieOptions } from "../lib/cookies";
import { createRouter, authedQuery, publicQuery } from "../middleware";
import {
  appendSessionCookie,
  githubEnabled,
  loginLocal,
  registerLocal,
} from "../auth/local-auth";
import { env } from "../lib/env";

const credentials = z.object({
  username: z.string().min(3).max(32),
  password: z.string().min(8).max(128),
});

/** Never leak the credential material of local accounts to the client. */
type UserRow = NonNullable<Awaited<ReturnType<typeof loginLocal>>>;
function publicUser(user: UserRow): Omit<UserRow, "passwordHash"> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { passwordHash, ...rest } = user;
  return rest;
}

export const authRouter = createRouter({
  // isOwner 供前端按 RBAC 约束裁剪管理入口（admin 任免仅 owner，见 docs/rbac-design.md）
  me: authedQuery.query(opts => ({
    ...publicUser(opts.ctx.user),
    isOwner: opts.ctx.user.unionId === env.ownerUnionId,
  })),

  /** Which sign-in mechanisms the login page should offer. */
  providers: publicQuery.query(() => ({
    local: true,
    github: githubEnabled(),
    kimi: false,
  })),

  register: publicQuery
    .input(credentials.extend({ name: z.string().max(64).optional() }))
    .mutation(async ({ ctx, input }) => {
      try {
        const user = await registerLocal(
          input.username,
          input.password,
          input.name
        );
        await appendSessionCookie(
          ctx.resHeaders,
          ctx.req.headers,
          user.unionId
        );
        return publicUser(user);
      } catch (err) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }),

  login: publicQuery.input(credentials).mutation(async ({ ctx, input }) => {
    try {
      const user = await loginLocal(input.username, input.password);
      await appendSessionCookie(ctx.resHeaders, ctx.req.headers, user.unionId);
      return publicUser(user);
    } catch (err) {
      throw new TRPCError({
        code: "UNAUTHORIZED",
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }),

  logout: authedQuery.mutation(async ({ ctx }) => {
    const opts = getSessionCookieOptions(ctx.req.headers);
    ctx.resHeaders.append(
      "set-cookie",
      cookie.stringifySetCookie({
        name: Session.cookieName,
        value: "",
        httpOnly: opts.httpOnly,
        path: opts.path,
        sameSite: opts.sameSite?.toLowerCase() as "lax" | "none",
        secure: opts.secure,
        partitioned: opts.partitioned,
        maxAge: 0,
      })
    );
    return { success: true };
  }),
});

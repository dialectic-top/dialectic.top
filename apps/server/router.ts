import { authRouter } from "./routers/auth-router";
import { debateRouter } from "./routers/debate-router";
import { aiRouter } from "./ai/router";
import { agentRouter } from "./routers/agent-router";
import { feedRouter } from "./routers/feed-router";
import { inviteRouter } from "./routers/invite-router";
import { friendRouter } from "./routers/friend-router";
import { userRouter } from "./routers/user-router";
import { reportRouter } from "./routers/report-router";
import { adminRouter } from "./routers/admin-router";
import { spaceRouter } from "./routers/space-router";
import { createRouter, publicQuery } from "./middleware";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  auth: authRouter,
  debate: debateRouter,
  ai: aiRouter,
  agent: agentRouter,
  feed: feedRouter,
  invite: inviteRouter,
  friend: friendRouter,
  user: userRouter,
  report: reportRouter,
  admin: adminRouter,
  space: spaceRouter,
});

export type AppRouter = typeof appRouter;

import { authRouter } from "./auth-router";
import { debateRouter } from "./debate-router";
import { aiRouter } from "./ai/router";
import { agentRouter } from "./routers/agent-router";
import { feedRouter } from "./routers/feed-router";
import { inviteRouter } from "./routers/invite-router";
import { chatRouter } from "./routers/chat-router";
import { friendRouter } from "./routers/friend-router";
import { userRouter } from "./routers/user-router";
import { createRouter, publicQuery } from "./middleware";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  auth: authRouter,
  debate: debateRouter,
  ai: aiRouter,
  agent: agentRouter,
  feed: feedRouter,
  invite: inviteRouter,
  chat: chatRouter,
  friend: friendRouter,
  user: userRouter,
});

export type AppRouter = typeof appRouter;

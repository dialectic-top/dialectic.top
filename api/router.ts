import { authRouter } from "./auth-router";
import { debateRouter } from "./debate-router";
import { aiRouter } from "./ai/router";
import { agentRouter } from "./routers/agent-router";
import { createRouter, publicQuery } from "./middleware";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  auth: authRouter,
  debate: debateRouter,
  ai: aiRouter,
  agent: agentRouter,
});

export type AppRouter = typeof appRouter;

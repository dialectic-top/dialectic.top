import type { Hono } from "hono";
import type { HttpBindings } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import fs from "fs";
import path from "path";
import { topicIdFromPath, topicOgMeta, injectOgTags } from "./og";
import { getTopicOgData } from "../queries/debate";

type App = Hono<{ Bindings: HttpBindings }>;

export function serveStaticFiles(app: App) {
  const distPath = path.resolve(import.meta.dirname, "../dist/public");

  // /topic/:id 的 HTML 注入 OpenGraph 标签（SPA og 必须服务端注入）；
  // OG 查询失败不阻断页面，回退无注入的 index.html
  app.get("/topic/:id", async c => {
    const indexPath = path.resolve(distPath, "index.html");
    let html = fs.readFileSync(indexPath, "utf-8");
    const id = topicIdFromPath(new URL(c.req.url).pathname);
    if (id) {
      try {
        const topic = await getTopicOgData(id);
        if (topic) {
          html = injectOgTags(
            html,
            topicOgMeta(topic, new URL(c.req.url).origin, id)
          );
        }
      } catch {
        // fall through: serve un-injected index.html
      }
    }
    return c.html(html);
  });

  app.use("*", serveStatic({ root: "./dist/public" }));

  app.notFound(c => {
    const accept = c.req.header("accept") ?? "";
    if (!accept.includes("text/html")) {
      return c.json({ error: "Not Found" }, 404);
    }
    const indexPath = path.resolve(distPath, "index.html");
    const content = fs.readFileSync(indexPath, "utf-8");
    return c.html(content);
  });
}

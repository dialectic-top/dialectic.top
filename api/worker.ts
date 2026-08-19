/**
 * Cloudflare Workers entry point.
 *
 * Routing:
 *   /api/*  → the Hono app (tRPC, OAuth callback, health check)
 *   else    → static assets, with SPA fallback to index.html for
 *             client-side routes such as /login or /topic/123
 *
 * Static assets are served through the ASSETS binding when the deployment
 * includes Workers Static Assets; otherwise from the manifest embedded in
 * the bundle (api/embedded-assets.ts, generated at build time).
 */
import app from "./boot";
import { setRuntimeEnv, getRuntimeBinding } from "./lib/env";
import { getEmbeddedAsset } from "./embedded-assets";

interface AssetsBinding {
  fetch: (req: Request) => Promise<Response>;
}

interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException?: () => void;
}

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".map": "application/json",
};

function contentTypeOf(pathname: string): string {
  const dot = pathname.lastIndexOf(".");
  const ext = dot >= 0 ? pathname.slice(dot).toLowerCase() : "";
  return CONTENT_TYPES[ext] ?? "application/octet-stream";
}

function serveEmbedded(pathname: string): Response | null {
  const asset = getEmbeddedAsset(pathname);
  if (!asset) return null;
  return new Response(asset, {
    status: 200,
    headers: {
      "content-type": contentTypeOf(pathname),
      "cache-control": pathname.startsWith("/assets/")
        ? "public, max-age=31536000, immutable"
        : "no-cache",
    },
  });
}

export default {
  async fetch(
    request: Request,
    bindings: Record<string, unknown>,
    ctx: ExecutionContextLike,
  ): Promise<Response> {
    // Install this request's bindings (env vars, D1, ASSETS) before any
    // application code reads them.
    setRuntimeEnv(bindings ?? null);

    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      // ExecutionContextLike mirrors the Workers type without depending on
      // @cloudflare/workers-types; Hono only uses waitUntil at runtime.
      return app.fetch(request, bindings, ctx as never);
    }

    const assets = getRuntimeBinding<AssetsBinding>("ASSETS");
    if (assets && typeof assets.fetch === "function") {
      const resp = await assets.fetch(request);
      const acceptsHtml = (request.headers.get("accept") ?? "").includes(
        "text/html",
      );
      if (resp.status === 404 && request.method === "GET" && acceptsHtml) {
        // SPA fallback for client-side routes.
        return assets.fetch(
          new Request(new URL("/index.html", request.url), request),
        );
      }
      return resp;
    }

    // Embedded-assets fallback (single-file deployment).
    const embedded = serveEmbedded(url.pathname);
    if (embedded) return embedded;
    if (
      request.method === "GET" &&
      (request.headers.get("accept") ?? "").includes("text/html")
    ) {
      const spa = serveEmbedded("/index.html");
      if (spa) return spa;
    }
    return new Response("Not Found", { status: 404 });
  },
};

import type { CookieOptions } from "hono/utils/cookie";

function isLocalhost(headers: Headers): boolean {
  const host = headers.get("host") || "";
  return host.startsWith("localhost:") || host.startsWith("127.0.0.1:");
}

export function getSessionCookieOptions(headers: Headers): CookieOptions {
  const localhost = isLocalhost(headers);

  return {
    httpOnly: true,
    path: "/",
    sameSite: localhost ? "Lax" : "None",
    secure: !localhost,
    // CHIPS: when the app runs inside a third-party context (e.g. the Kimi
    // preview iframe), Chrome blocks SameSite=None cookies unless they are
    // Partitioned. Without it, login state cannot persist there.
    partitioned: !localhost,
  };
}

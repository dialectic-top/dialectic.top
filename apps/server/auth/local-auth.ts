/**
 * Self-hosted authentication — local username/password + optional GitHub OAuth.
 *
 * Two mechanisms, both backed by the app's own database:
 *
 * 1. Local username/password accounts (PBKDF2 via Web Crypto, so the same
 *    code runs on Node and on Cloudflare Workers). Local users are stored
 *    with unionId = "local:<username>" and a passwordHash; OAuth users keep
 *    passwordHash NULL.
 * 2. GitHub OAuth, enabled when GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET are
 *    configured. GitHub users are stored with unionId = "gh:<github id>".
 *
 * Sessions are JWT cookies signed with APP_SECRET.
 */
import type { Context } from "hono";
import { setCookie, getCookie, deleteCookie } from "hono/cookie";
import * as cookie from "cookie";
import { env } from "../lib/env";
import { getSessionCookieOptions } from "../lib/cookies";
import { Session } from "@dialectic/contracts/constants";
import { signSessionToken } from "./session";
import { findUserByUnionId, upsertUser } from "../queries/users";
import { assertContentAllowed } from "../moderation";

// ---------------------------------------------------------------------------
// Password hashing (PBKDF2-SHA256, Web Crypto)
// ---------------------------------------------------------------------------

const PBKDF2_ITERATIONS = 100_000;
const encoder = new TextEncoder();

function toBase64(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function pbkdf2(
  password: string,
  salt: Uint8Array,
  iterations: number
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: salt as Uint8Array<ArrayBuffer>,
      iterations,
    },
    key,
    256
  );
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2:${PBKDF2_ITERATIONS}:${toBase64(salt)}:${toBase64(hash)}`;
}

export async function verifyPassword(
  password: string,
  stored: string
): Promise<boolean> {
  const [scheme, iterStr, saltB64, hashB64] = stored.split(":");
  if (scheme !== "pbkdf2" || !iterStr || !saltB64 || !hashB64) return false;
  const iterations = parseInt(iterStr, 10);
  if (!Number.isFinite(iterations) || iterations <= 0) return false;
  const expected = fromBase64(hashB64);
  const actual = await pbkdf2(password, fromBase64(saltB64), iterations);
  if (actual.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ expected[i];
  return diff === 0;
}

// ---------------------------------------------------------------------------
// Local username/password accounts
// ---------------------------------------------------------------------------

export const USERNAME_PATTERN = /^[A-Za-z0-9_-]{3,32}$/;

export function localUnionId(username: string): string {
  return `local:${username.toLowerCase()}`;
}

export async function registerLocal(
  username: string,
  password: string,
  displayName?: string
) {
  if (!USERNAME_PATTERN.test(username)) {
    throw new Error(
      "用户名需为 3–32 位字母、数字、下划线或连字符 / Username must be 3–32 letters, digits, '_' or '-'"
    );
  }
  if (password.length < 8) {
    throw new Error("密码至少 8 位 / Password must be at least 8 characters");
  }
  const unionId = localUnionId(username);
  if (await findUserByUnionId(unionId)) {
    throw new Error("用户名已被占用 / Username is already taken");
  }
  await assertContentAllowed(username, "username");
  const passwordHash = await hashPassword(password);
  await upsertUser({
    unionId,
    name: displayName?.trim() || username,
    passwordHash,
    lastSignInAt: new Date(),
  });
  const user = await findUserByUnionId(unionId);
  if (!user) throw new Error("注册失败，请重试 / Registration failed, retry");
  return user;
}

export async function loginLocal(username: string, password: string) {
  const user = await findUserByUnionId(localUnionId(username));
  if (!user?.passwordHash) {
    throw new Error("用户名或密码错误 / Invalid username or password");
  }
  if (!(await verifyPassword(password, user.passwordHash))) {
    throw new Error("用户名或密码错误 / Invalid username or password");
  }
  await upsertUser({ unionId: user.unionId, lastSignInAt: new Date() });
  return user;
}

/** Issue a session cookie for a user onto a tRPC response. */
export async function appendSessionCookie(
  resHeaders: Headers,
  reqHeaders: Headers,
  unionId: string
): Promise<void> {
  const token = await signSessionToken({ unionId, clientId: env.appId });
  const opts = getSessionCookieOptions(reqHeaders);
  resHeaders.append(
    "set-cookie",
    cookie.stringifySetCookie({
      name: Session.cookieName,
      value: token,
      httpOnly: opts.httpOnly,
      path: opts.path,
      sameSite: opts.sameSite?.toLowerCase() as "lax" | "none",
      secure: opts.secure,
      partitioned: opts.partitioned,
      maxAge: Session.maxAgeMs / 1000,
    })
  );
}

/** Awaitable variant for Hono route handlers (cookie must be set before return). */
export async function issueSession(c: Context, unionId: string): Promise<void> {
  const token = await signSessionToken({ unionId, clientId: env.appId });
  const opts = getSessionCookieOptions(c.req.raw.headers);
  setCookie(c, Session.cookieName, token, {
    ...opts,
    maxAge: Session.maxAgeMs / 1000,
  });
}

// ---------------------------------------------------------------------------
// GitHub OAuth (optional — requires GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET)
// ---------------------------------------------------------------------------

const GH_STATE_COOKIE = "gh_oauth_state";

export function githubEnabled(): boolean {
  return Boolean(env.githubClientId && env.githubClientSecret);
}

export function createGithubStartHandler() {
  return (c: Context) => {
    if (!githubEnabled()) {
      return c.redirect(
        `/login?error=${encodeURIComponent("GitHub 登录未配置 / GitHub sign-in is not configured")}`,
        302
      );
    }
    const state = toBase64(crypto.getRandomValues(new Uint8Array(16)));
    const isSecure = new URL(c.req.url).protocol === "https:";
    setCookie(c, GH_STATE_COOKIE, state, {
      httpOnly: true,
      path: "/",
      sameSite: "Lax",
      secure: isSecure,
      maxAge: 600,
    });
    const redirectUri = `${new URL(c.req.url).origin}/api/oauth/github/callback`;
    const url = new URL("https://github.com/login/oauth/authorize");
    url.searchParams.set("client_id", env.githubClientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("scope", "read:user");
    url.searchParams.set("state", state);
    return c.redirect(url.toString(), 302);
  };
}

interface GithubUser {
  id: number;
  login: string;
  name: string | null;
  avatar_url: string;
}

export function createGithubCallbackHandler() {
  return async (c: Context) => {
    const fail = (detail: string) =>
      c.redirect(`/login?error=${encodeURIComponent(detail)}`, 302);

    if (!githubEnabled()) {
      return fail("GitHub 登录未配置 / GitHub sign-in is not configured");
    }
    const ghError = c.req.query("error");
    if (ghError) {
      return fail(`GitHub: ${c.req.query("error_description") ?? ghError}`);
    }
    const code = c.req.query("code");
    const state = c.req.query("state");
    const savedState = getCookie(c, GH_STATE_COOKIE);
    deleteCookie(c, GH_STATE_COOKIE, { path: "/" });
    if (!code || !state || !savedState || state !== savedState) {
      return fail(
        "GitHub 登录状态校验失败，请重试 / State check failed, please retry"
      );
    }

    try {
      const redirectUri = `${new URL(c.req.url).origin}/api/oauth/github/callback`;
      const tokenResp = await fetch(
        "https://github.com/login/oauth/access_token",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/json",
          },
          body: new URLSearchParams({
            client_id: env.githubClientId,
            client_secret: env.githubClientSecret,
            code,
            redirect_uri: redirectUri,
          }).toString(),
        }
      );
      const tokenJson = (await tokenResp.json()) as {
        access_token?: string;
        error?: string;
        error_description?: string;
      };
      if (!tokenJson.access_token) {
        throw new Error(
          `GitHub token exchange failed: ${tokenJson.error_description ?? tokenJson.error ?? tokenResp.status}`
        );
      }

      const userResp = await fetch("https://api.github.com/user", {
        headers: {
          Authorization: `Bearer ${tokenJson.access_token}`,
          Accept: "application/vnd.github+json",
          // api.github.com rejects requests without a User-Agent.
          "User-Agent": "dialectic-app",
        },
      });
      if (!userResp.ok) {
        throw new Error(`GitHub profile fetch failed (${userResp.status})`);
      }
      const gh = (await userResp.json()) as GithubUser;
      if (!gh?.id) throw new Error("GitHub profile missing id");

      const unionId = `gh:${gh.id}`;
      await upsertUser({
        unionId,
        name: gh.name || gh.login,
        avatar: gh.avatar_url,
        lastSignInAt: new Date(),
      });
      await issueSession(c, unionId);
      return c.redirect("/", 302);
    } catch (error) {
      console.error("[GitHub OAuth] Callback failed", error);
      return fail(error instanceof Error ? error.message : String(error));
    }
  };
}

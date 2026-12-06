/**
 * Authentication helpers — session verification.
 *
 * Sessions are JWT cookies signed with APP_SECRET.
 */
import * as cookie from "cookie";
import * as jose from "jose";
import { env } from "../lib/env";
import { Session } from "@dialectic/contracts/constants";
import { Errors } from "@dialectic/contracts/errors";
import { findUserByUnionId, promoteToAdmin } from "../queries/users";
import type { SessionPayload } from "../types";

const JWT_ALG = "HS256";

export async function signSessionToken(
  payload: SessionPayload
): Promise<string> {
  const secret = new TextEncoder().encode(env.appSecret);
  return new jose.SignJWT(payload)
    .setProtectedHeader({ alg: JWT_ALG })
    .setIssuedAt()
    .setExpirationTime("1 year")
    .sign(secret);
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  if (!token) {
    console.warn("[session] No token provided for verification.");
    return null;
  }
  try {
    const secret = new TextEncoder().encode(env.appSecret);
    const { payload } = await jose.jwtVerify(token, secret, {
      algorithms: [JWT_ALG],
    });
    const { unionId, clientId } = payload;
    if (!unionId || !clientId) {
      console.warn("[session] JWT payload missing required fields.");
      return null;
    }
    return { unionId, clientId } as SessionPayload;
  } catch (error) {
    console.warn("[session] JWT verification failed:", error);
    return null;
  }
}

export async function authenticateRequest(headers: Headers) {
  const cookies = cookie.parseCookie(headers.get("cookie") || "");
  const token = cookies[Session.cookieName];
  if (!token) {
    console.warn("[auth] No session cookie found in request.");
    throw Errors.forbidden("Invalid authentication token.");
  }
  const claim = await verifySessionToken(token);
  if (!claim) {
    throw Errors.forbidden("Invalid authentication token.");
  }
  const user = await findUserByUnionId(claim.unionId);
  if (!user) {
    throw Errors.forbidden("User not found. Please re-login.");
  }
  // 封禁即刻生效：已有 JWT 未过期也一律视为未登录（context 层catch后按匿名处理）
  if (user.isBanned) {
    throw Errors.forbidden("Account is banned.");
  }
  // owner 即时提权：unionId 匹配 OWNER_UNION_ID 即保证 admin——不依赖登录
  // 路径的 upsert，「先登录、后配置」的既有会话刷新页面即生效
  if (user.unionId === env.ownerUnionId && user.role !== "admin") {
    await promoteToAdmin(user.unionId);
    user.role = "admin";
  }
  return user;
}

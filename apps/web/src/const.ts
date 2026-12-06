export const LOGIN_PATH = "/login";

/** 登录后回跳目标：仅接受站内路径（"/" 开头且非 "//"），防开放重定向 */
export function safeRedirectPath(raw: string | null): string {
  if (raw && raw.startsWith("/") && !raw.startsWith("//")) return raw;
  return "/";
}

/** 带登录后回跳参数的登录页链接 */
export function loginPathWithRedirect(path: string): string {
  return `${LOGIN_PATH}?redirect=${encodeURIComponent(path)}`;
}

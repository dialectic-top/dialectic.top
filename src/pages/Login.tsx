import { Link, useSearchParams } from "react-router";

function getOAuthUrl() {
  const kimiAuthUrl = import.meta.env.VITE_KIMI_AUTH_URL;
  const appID = import.meta.env.VITE_APP_ID;
  const redirectUri = `${window.location.origin}/api/oauth/callback`;
  const state = btoa(redirectUri);

  const url = new URL(`${kimiAuthUrl}/api/oauth/authorize`);
  url.searchParams.set("client_id", appID);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "profile");
  url.searchParams.set("state", state);

  return url.toString();
}

export default function Login() {
  const [searchParams] = useSearchParams();
  const error = searchParams.get("error");

  return (
    <div className="grid-lines flex min-h-screen items-center justify-center bg-paper px-5">
      <div className="w-full max-w-sm border border-line bg-paper p-8 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center bg-ink font-serif text-2xl font-bold text-paper">
          辩
        </span>
        <h1 className="mt-6 font-serif text-2xl font-semibold">
          进入辩证场
        </h1>
        <p className="mt-1 text-[11px] uppercase tracking-[0.24em] text-ink-3">
          Enter the arena · dialectic.top
        </p>
        {error && (
          <div className="mt-6 border border-seal/40 bg-seal/5 px-4 py-3 text-left">
            <p className="text-[12px] font-semibold text-seal">
              登录未完成，请重试
            </p>
            <p className="mt-1 break-all text-[11px] leading-relaxed text-ink-3">
              {error}
            </p>
            <p className="mt-2 text-[11px] leading-relaxed text-ink-3">
              授权码一次性且短时效：停留在授权页过久或刷新回调页都会使其失效，重新点击下方按钮即可。
            </p>
          </div>
        )}
        <button
          className="mt-8 w-full bg-seal py-3 text-[13px] font-semibold uppercase tracking-[0.16em] text-paper transition-colors hover:bg-seal-deep"
          onClick={() => {
            // The preview runs inside an iframe: kimi.com refuses to be framed,
            // so the OAuth page must be opened at the top level.
            const url = getOAuthUrl();
            if (window.top && window.top !== window) {
              window.top.location.href = url;
            } else {
              window.location.href = url;
            }
          }}
        >
          使用 Kimi 登录 · Sign in with Kimi
        </button>
        <Link
          to="/"
          className="mt-6 inline-block text-[12px] text-ink-3 underline-offset-4 hover:text-seal hover:underline"
        >
          ← 返回首页 Back to index
        </Link>
      </div>
    </div>
  );
}

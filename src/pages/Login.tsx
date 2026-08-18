import { Link } from "react-router";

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
        <button
          className="mt-8 w-full bg-seal py-3 text-[13px] font-semibold uppercase tracking-[0.16em] text-paper transition-colors hover:bg-seal-deep"
          onClick={() => {
            window.location.href = getOAuthUrl();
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

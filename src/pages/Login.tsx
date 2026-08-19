import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { trpc } from "@/providers/trpc";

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

function topLevelNavigate(url: string) {
  // The preview runs inside an iframe: kimi.com refuses to be framed,
  // so OAuth pages must be opened at the top level.
  if (window.top && window.top !== window) {
    window.top.location.href = url;
  } else {
    window.location.href = url;
  }
}

const inputCls =
  "w-full border border-line bg-paper px-3 py-2.5 text-[13px] text-ink placeholder:text-ink-3/60 focus:border-ink focus:outline-none";

export default function Login() {
  const [searchParams] = useSearchParams();
  const oauthError = searchParams.get("error");
  const navigate = useNavigate();
  const utils = trpc.useUtils();

  const providers = trpc.auth.providers.useQuery(undefined, {
    staleTime: Infinity,
    retry: false,
  });

  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const onSuccess = async () => {
    await utils.invalidate();
    navigate("/");
  };
  const onError = (err: { message?: string }) =>
    setFormError(err.message ?? "操作失败 / Failed");

  const loginMutation = trpc.auth.login.useMutation({ onSuccess, onError });
  const registerMutation = trpc.auth.register.useMutation({ onSuccess, onError });
  const pending = loginMutation.isPending || registerMutation.isPending;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (mode === "login") {
      loginMutation.mutate({ username: username.trim(), password });
    } else {
      registerMutation.mutate({
        username: username.trim(),
        password,
        name: name.trim() || undefined,
      });
    }
  };

  const error = formError ?? oauthError;

  return (
    <div className="grid-lines flex min-h-screen items-center justify-center bg-paper px-5 py-10">
      <div className="w-full max-w-sm border border-line bg-paper p-8">
        <div className="text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center bg-ink font-serif text-2xl font-bold text-paper">
            辩
          </span>
          <h1 className="mt-6 font-serif text-2xl font-semibold">
            进入辩证场
          </h1>
          <p className="mt-1 text-[11px] uppercase tracking-[0.24em] text-ink-3">
            Enter the arena · dialectic.top
          </p>
        </div>

        {error && (
          <div className="mt-6 border border-seal/40 bg-seal/5 px-4 py-3 text-left">
            <p className="text-[12px] font-semibold text-seal">
              登录未完成，请重试
            </p>
            <p className="mt-1 break-all text-[11px] leading-relaxed text-ink-3">
              {error}
            </p>
          </div>
        )}

        {/* 账号密码 / Local credentials */}
        <div className="mt-8 flex border border-line text-[12px] font-semibold uppercase tracking-[0.14em]">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setFormError(null);
            }}
            className={`flex-1 py-2 transition-colors ${
              mode === "login" ? "bg-ink text-paper" : "text-ink-3 hover:text-ink"
            }`}
          >
            登录 · Sign in
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("register");
              setFormError(null);
            }}
            className={`flex-1 py-2 transition-colors ${
              mode === "register" ? "bg-ink text-paper" : "text-ink-3 hover:text-ink"
            }`}
          >
            注册 · Register
          </button>
        </div>

        <form onSubmit={submit} className="mt-4 space-y-3 text-left">
          <input
            className={inputCls}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="用户名 Username（3–32 位字母/数字/_/-）"
            autoComplete="username"
            required
            minLength={3}
            maxLength={32}
          />
          {mode === "register" && (
            <input
              className={inputCls}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="显示名称 Display name（可选，默认为用户名）"
              maxLength={64}
            />
          )}
          <input
            className={inputCls}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={
              mode === "register"
                ? "密码 Password（至少 8 位）"
                : "密码 Password"
            }
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            required
            minLength={8}
          />
          <button
            type="submit"
            disabled={pending}
            className="w-full bg-seal py-3 text-[13px] font-semibold uppercase tracking-[0.16em] text-paper transition-colors hover:bg-seal-deep disabled:opacity-50"
          >
            {pending
              ? "…"
              : mode === "login"
                ? "登录 · Sign in"
                : "创建账号 · Create account"}
          </button>
        </form>

        {/* 第三方登录 / Third-party */}
        <div className="mt-6 flex items-center gap-3 text-[10px] uppercase tracking-[0.2em] text-ink-3">
          <span className="h-px flex-1 bg-line" />
          或 · or
          <span className="h-px flex-1 bg-line" />
        </div>

        {providers.data?.github && (
          <button
            type="button"
            className="mt-4 w-full border border-ink py-3 text-[13px] font-semibold uppercase tracking-[0.16em] text-ink transition-colors hover:bg-ink hover:text-paper"
            onClick={() => topLevelNavigate("/api/oauth/github")}
          >
            使用 GitHub 登录 · Sign in with GitHub
          </button>
        )}

        <button
          type="button"
          className="mt-4 w-full border border-line py-3 text-[13px] font-semibold uppercase tracking-[0.16em] text-ink-3 transition-colors hover:border-ink hover:text-ink"
          onClick={() => topLevelNavigate(getOAuthUrl())}
        >
          使用 Kimi 登录 · Sign in with Kimi
        </button>

        <div className="text-center">
          <Link
            to="/"
            className="mt-6 inline-block text-[12px] text-ink-3 underline-offset-4 hover:text-seal hover:underline"
          >
            ← 返回首页 Back to index
          </Link>
        </div>
      </div>
    </div>
  );
}

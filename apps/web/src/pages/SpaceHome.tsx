import { useState } from "react";
import { Link, useParams } from "react-router";
import { SiteNav } from "@/components/SiteNav";
import { useAuth } from "@/hooks/useAuth";
import { loginPathWithRedirect } from "@/const";
import { useI18n, type DictKey } from "@/i18n";
import { trpc } from "@/providers/trpc";
import { Input } from "@/components/ui/input";

export default function SpaceHome() {
  const { slug = "" } = useParams<{ slug: string }>();
  const { t } = useI18n();
  const { user, isAuthenticated } = useAuth();
  const utils = trpc.useUtils();

  const spaceQuery = trpc.space.get.useQuery({ slug }, { retry: false });
  const space = spaceQuery.data;
  const hasAccess = space?.hasAccess === true;

  const topicsQuery = trpc.space.topics.useQuery(
    { slug },
    { enabled: hasAccess, retry: false }
  );

  const [password, setPassword] = useState("");
  const joinMutation = trpc.space.join.useMutation({
    onSuccess: () => {
      setPassword("");
      utils.space.get.invalidate({ slug });
    },
  });

  const canManage =
    hasAccess && (space.viewerRole === "owner" || user?.role === "admin");

  return (
    <div className="min-h-screen bg-paper">
      <SiteNav />
      <main className="mx-auto max-w-4xl px-5 pb-24 pt-10">
        <Link
          to="/s"
          className="text-[12px] font-medium uppercase tracking-[0.2em] text-ink-3 transition-colors hover:text-seal"
        >
          ← {t("spaces.title")}
        </Link>

        {spaceQuery.isLoading && (
          <p className="py-24 text-center text-[13px] text-ink-3">
            {t("common.loading")}
          </p>
        )}

        {!spaceQuery.isLoading && !space && (
          <p className="py-24 text-center font-serif text-xl text-ink-2">
            {t("topic.notfound")}
          </p>
        )}

        {/* ── 密码门 ───────────────────────────────────────── */}
        {space && !hasAccess && (
          <div className="mx-auto mt-16 max-w-md border border-line bg-paper-deep/30 p-8 text-center">
            <h1 className="font-serif text-2xl font-semibold">
              {t("space.gate.title")}
            </h1>
            <p className="mt-2 text-[13px] text-ink-3">
              {space.name} · {t("space.gate.hint")}
            </p>
            {isAuthenticated ? (
              <form
                className="mt-6 flex gap-2"
                onSubmit={e => {
                  e.preventDefault();
                  joinMutation.mutate({ slug, password });
                }}
              >
                <Input
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder={t("space.gate.ph")}
                  aria-label={t("space.gate.ph")}
                  className="h-auto rounded-none border-line bg-paper px-4 py-2.5 text-[14px] focus-visible:ring-seal"
                />
                <button
                  disabled={password.length === 0 || joinMutation.isPending}
                  className="shrink-0 bg-seal px-6 py-2.5 text-[13px] font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:bg-seal-deep disabled:opacity-40"
                >
                  {t("space.gate.submit")}
                </button>
              </form>
            ) : (
              <Link
                to={loginPathWithRedirect(window.location.pathname)}
                className="mt-6 inline-block bg-ink px-6 py-2.5 text-[12px] font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:bg-seal"
              >
                {t("compose.login.cta")}
              </Link>
            )}
            {joinMutation.error && (
              <p className="mt-3 text-[13px] text-seal">
                {joinMutation.error.message}
              </p>
            )}
          </div>
        )}

        {/* ── 空间内容 ─────────────────────────────────────── */}
        {space && hasAccess && (
          <>
            <header className="mt-6 flex flex-wrap items-baseline justify-between gap-3">
              <div>
                <h1 className="font-serif text-3xl font-semibold">
                  {space.name}
                  <span className="ml-3 text-[11px] font-sans font-normal uppercase tracking-[0.18em] text-ink-3">
                    /s/{space.slug}
                  </span>
                  {space.visibility === "password" && (
                    <span className="ml-2 border border-seal px-1.5 py-0.5 text-[10px] font-sans font-semibold text-seal">
                      {t("spaces.password")}
                    </span>
                  )}
                </h1>
                {space.description && (
                  <p className="mt-2 max-w-2xl text-[13.5px] leading-relaxed text-ink-2">
                    {space.description}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-3">
                {canManage && (
                  <Link
                    to={`/s/${slug}/settings`}
                    className="border border-line px-4 py-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-ink-2 transition-colors hover:border-ink"
                  >
                    {t("space.settings")}
                  </Link>
                )}
                {isAuthenticated && (
                  <Link
                    to={`/new?space=${slug}`}
                    className="bg-ink px-4 py-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:bg-seal"
                  >
                    {t("space.newTopic")}
                  </Link>
                )}
              </div>
            </header>

            <section className="mt-8">
              {topicsQuery.isLoading ? (
                <p className="py-16 text-center text-[13px] text-ink-3">
                  {t("common.loading")}
                </p>
              ) : (topicsQuery.data?.items.length ?? 0) === 0 ? (
                <p className="border border-dashed border-line px-5 py-12 text-center text-[13px] italic text-ink-3">
                  {t("space.topics.empty")}
                </p>
              ) : (
                <ol className="border-t border-line">
                  {topicsQuery.data!.items.map(topic => (
                    <li key={topic.id} className="border-b border-line">
                      <Link
                        to={`/topic/${topic.id}`}
                        className="group flex flex-wrap items-baseline justify-between gap-2 py-4 transition-colors hover:bg-paper-deep/40"
                      >
                        <span>
                          <span className="reveal-underline font-serif text-lg font-semibold leading-snug">
                            {topic.title}
                          </span>
                          <span className="ml-3 text-[11px] uppercase tracking-[0.18em] text-ink-3">
                            {t(`cat.${topic.category}` as DictKey)}
                          </span>
                        </span>
                        <span className="text-[12px] tabular-nums text-ink-3">
                          <span className="text-seal">{topic.thesisCount}</span>
                          {" / "}
                          {topic.antithesisCount}
                          {" / "}
                          <span className="italic">{topic.synthesisCount}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}

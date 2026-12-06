import { Link } from "react-router";
import { SiteNav } from "@/components/SiteNav";
import { useAuth } from "@/hooks/useAuth";
import { loginPathWithRedirect } from "@/const";
import { useI18n } from "@/i18n";
import { trpc } from "@/providers/trpc";

export default function Spaces() {
  const { t } = useI18n();
  const { isAuthenticated } = useAuth();
  const spacesQuery = trpc.space.list.useQuery();
  const spaces = spacesQuery.data ?? [];

  return (
    <div className="min-h-screen bg-paper">
      <SiteNav />
      <main className="mx-auto max-w-4xl px-5 pb-24 pt-10">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-3xl font-semibold">
              {t("spaces.title")}
            </h1>
            <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-ink-2">
              {t("spaces.sub")}
            </p>
          </div>
          <Link
            to={
              isAuthenticated
                ? "/s/new"
                : loginPathWithRedirect(window.location.pathname)
            }
            className="bg-ink px-5 py-2.5 text-[12px] font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:bg-seal"
          >
            {t("spaces.create")}
          </Link>
        </header>

        {spacesQuery.isLoading ? (
          <p className="py-24 text-center text-[13px] text-ink-3">
            {t("common.loading")}
          </p>
        ) : spaces.length === 0 ? (
          <p className="mt-10 border border-dashed border-line px-5 py-12 text-center text-[13px] italic text-ink-3">
            {t("spaces.empty")}
          </p>
        ) : (
          <div className="mt-8 space-y-3">
            {spaces.map(s => (
              <Link
                key={s.id}
                to={`/s/${s.slug}`}
                className="block border border-line bg-paper p-5 transition-colors hover:border-ink"
              >
                <p className="font-serif text-lg font-semibold text-ink">
                  {s.name}
                  <span className="ml-3 text-[11px] font-sans font-normal uppercase tracking-[0.18em] text-ink-3">
                    /s/{s.slug}
                  </span>
                </p>
                {s.description && (
                  <p className="mt-1 text-[13px] text-ink-2">{s.description}</p>
                )}
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

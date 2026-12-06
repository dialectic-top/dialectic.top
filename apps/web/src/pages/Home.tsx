import { useEffect } from "react";
import { Link, useLocation } from "react-router";
import { SiteNav } from "@/components/SiteNav";
import { useI18n, type DictKey } from "@/i18n";
import { trpc } from "@/providers/trpc";

/** react-router intercepts hash links without scrolling — do it manually. */
function useHashScroll() {
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById(hash.slice(1));
    if (el) {
      // Wait one frame so the section has its final layout before scrolling.
      requestAnimationFrame(() =>
        el.scrollIntoView({ behavior: "smooth", block: "start" })
      );
    }
  }, [hash]);
}

function padNo(id: number) {
  return `No.${String(id).padStart(3, "0")}`;
}

function catKey(category: string): DictKey {
  const k = `cat.${category}` as DictKey;
  return k in catKeys ? k : "cat.general";
}
const catKeys: Record<string, true> = {
  "cat.general": true,
  "cat.tech": true,
  "cat.society": true,
  "cat.economy": true,
  "cat.ethics": true,
  "cat.art": true,
  "cat.science": true,
};

function TriptychStep({
  no,
  titleKey,
  descKey,
  last,
}: {
  no: string;
  titleKey: DictKey;
  descKey: DictKey;
  last?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className="relative flex-1 px-5 py-6">
      <span className="font-serif text-[13px] italic text-ink-3">{no}</span>
      <h3 className="mt-2 font-serif text-2xl font-semibold">{t(titleKey)}</h3>
      <p className="mt-1 text-[13px] leading-relaxed text-ink-2">
        {t(descKey)}
      </p>
      {!last && (
        <span className="absolute right-[-10px] top-1/2 hidden -translate-y-1/2 font-serif text-xl text-seal md:block">
          →
        </span>
      )}
    </div>
  );
}

export default function Home() {
  const { t, lang } = useI18n();
  useHashScroll();
  const stats = trpc.debate.stats.useQuery();
  const list = trpc.debate.list.useInfiniteQuery(
    { limit: 20 },
    { getNextPageParam: lastPage => lastPage.nextCursor }
  );
  const topics = list.data?.pages.flatMap(p => p.items) ?? [];

  const fmtDate = (d: Date) =>
    new Date(d).toLocaleDateString(lang === "zh" ? "zh-CN" : "en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });

  return (
    <div className="min-h-screen bg-paper">
      <SiteNav />

      {/* ── Hero ─────────────────────────────────────────────── */}
      <section className="grid-lines relative overflow-hidden">
        <span
          aria-hidden
          className="pointer-events-none absolute -right-8 top-6 select-none font-serif text-[22rem] font-black leading-none text-ink/[0.05] md:text-[30rem]"
        >
          辩
        </span>
        <div className="relative mx-auto max-w-6xl px-5 pb-16 pt-20 md:pt-28">
          <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-seal">
            {t("hero.kicker")}
          </p>
          <h1 className="mt-6 font-serif font-semibold leading-[1.08] tracking-tight">
            <span className="block text-5xl md:text-7xl">
              {t("hero.line1")}
            </span>
            <span className="block text-5xl text-seal md:text-7xl">
              {t("hero.line2")}
            </span>
          </h1>
          <p className="mt-8 max-w-xl text-[15px] leading-relaxed text-ink-2">
            {t("hero.sub")}
          </p>
          <div className="mt-10 flex flex-wrap items-center gap-4">
            <a
              href="#index"
              className="bg-ink px-6 py-3 text-[13px] font-semibold uppercase tracking-[0.16em] text-paper transition-colors hover:bg-seal"
            >
              {t("hero.cta.browse")}
            </a>
            <Link
              to="/new"
              className="border border-ink px-6 py-3 text-[13px] font-semibold uppercase tracking-[0.16em] text-ink transition-colors hover:border-seal hover:text-seal"
            >
              {t("hero.cta.new")}
            </Link>
          </div>
        </div>

        {/* thesis → antithesis → synthesis */}
        <div className="mx-auto max-w-6xl px-5 pb-16">
          <div className="hairline-t hairline-b flex flex-col divide-y divide-line md:flex-row md:divide-x md:divide-y-0">
            <TriptychStep
              no="I."
              titleKey="step.thesis"
              descKey="step.thesis.desc"
            />
            <TriptychStep
              no="II."
              titleKey="step.antithesis"
              descKey="step.antithesis.desc"
            />
            <TriptychStep
              no="III."
              titleKey="step.synthesis"
              descKey="step.synthesis.desc"
              last
            />
          </div>
        </div>
      </section>

      {/* ── Stats strip ──────────────────────────────────────── */}
      <section className="hairline-t hairline-b bg-paper-deep/50">
        <div className="mx-auto grid max-w-6xl grid-cols-3 divide-x divide-line px-5">
          {(
            [
              ["stats.topics", stats.data?.topics],
              ["stats.arguments", stats.data?.arguments],
              ["stats.endorsements", stats.data?.endorsements],
            ] as [DictKey, number | undefined][]
          ).map(([key, value]) => (
            <div key={key} className="px-4 py-6 text-center md:px-8">
              <div className="font-serif text-3xl font-semibold tabular-nums md:text-4xl">
                {value ?? "—"}
              </div>
              <div className="label-en mt-2">{t(key)}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ── Topic index ──────────────────────────────────────── */}
      <section id="index" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-16">
        <div className="flex items-end justify-between">
          <div>
            <h2 className="font-serif text-3xl font-semibold md:text-4xl">
              {t("index.title")}
            </h2>
            <p className="mt-2 text-[13px] text-ink-3">{t("index.sub")}</p>
          </div>
          <span className="hidden font-serif text-5xl italic leading-none text-line md:block">
            §
          </span>
        </div>

        <div className="hairline-t mt-8 hidden grid-cols-[90px_1fr_130px_80px_150px] gap-4 border-b border-line pb-2 md:grid">
          <span className="label-en">№</span>
          <span className="label-en">{t("index.col.debate")}</span>
          <span className="label-en text-center">{t("index.col.sides")}</span>
          <span className="label-en text-center">{t("index.col.seals")}</span>
          <span className="label-en text-right">{t("index.col.by")}</span>
        </div>

        {list.isLoading && (
          <div className="py-16 text-center text-[13px] text-ink-3">
            {t("common.loading")}
          </div>
        )}

        {list.isError && (
          <div role="alert" className="hairline-b py-16 text-center">
            <p className="text-[13px] text-seal">{t("index.error")}</p>
            <button
              type="button"
              onClick={() => list.refetch()}
              className="mt-4 inline-block border border-ink px-5 py-2 text-[12px] font-semibold uppercase tracking-[0.16em] hover:border-seal hover:text-seal"
            >
              {t("common.retry")}
            </button>
          </div>
        )}

        {!list.isLoading && !list.isError && topics.length === 0 && (
          <div className="hairline-b py-16 text-center">
            <p className="font-serif text-lg text-ink-2">{t("index.empty")}</p>
            <Link
              to="/new"
              className="mt-4 inline-block border border-ink px-5 py-2 text-[12px] font-semibold uppercase tracking-[0.16em] hover:border-seal hover:text-seal"
            >
              {t("hero.cta.new")}
            </Link>
          </div>
        )}

        <ol>
          {topics.map(topic => (
            <li key={topic.id} className="hairline-b">
              <Link
                to={`/topic/${topic.id}`}
                className="group grid grid-cols-1 gap-2 py-5 transition-colors hover:bg-paper-deep/40 md:grid-cols-[90px_1fr_130px_80px_150px] md:items-center md:gap-4"
              >
                <span className="font-serif text-[13px] italic text-ink-3">
                  {padNo(topic.id)}
                </span>
                <span>
                  <span className="reveal-underline font-serif text-lg font-semibold leading-snug md:text-xl">
                    {topic.title}
                  </span>
                  <span className="mt-1 block text-[11px] uppercase tracking-[0.18em] text-ink-3">
                    {t(catKey(topic.category))}
                    {topic.spaceSlug !== "agora" && (
                      <span className="ml-2 normal-case tracking-normal text-seal">
                        ⌂ {topic.spaceName}
                      </span>
                    )}
                  </span>
                </span>
                <span className="text-center text-[13px] tabular-nums text-ink-2">
                  <span className="text-seal">{topic.thesisCount}</span>
                  {" / "}
                  {topic.antithesisCount}
                  {" / "}
                  <span className="italic">{topic.synthesisCount}</span>
                </span>
                <span className="text-center font-serif text-lg tabular-nums text-ink">
                  {topic.endorsementCount}
                </span>
                <span className="text-right text-[12px] leading-tight text-ink-3">
                  {topic.authorName ?? t("common.anonymous")}
                  <span className="block">{fmtDate(topic.createdAt)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>

        {list.hasNextPage && (
          <div className="pt-8 text-center">
            <button
              type="button"
              onClick={() => list.fetchNextPage()}
              disabled={list.isFetchingNextPage}
              className="border border-ink px-6 py-2.5 text-[12px] font-semibold uppercase tracking-[0.16em] transition-colors hover:border-seal hover:text-seal disabled:opacity-40"
            >
              {list.isFetchingNextPage
                ? t("common.loading")
                : t("index.loadMore")}
            </button>
          </div>
        )}
      </section>

      {/* ── Manifesto (ink band) ─────────────────────────────── */}
      <section id="method" className="scroll-mt-20 bg-ink text-paper">
        <div className="mx-auto max-w-6xl px-5 py-20">
          <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-seal">
            {t("manifesto.kicker")}
          </p>
          <h2 className="mt-4 max-w-2xl font-serif text-4xl font-semibold leading-tight md:text-5xl">
            {t("manifesto.title")}
          </h2>
          <div className="mt-14 grid gap-10 md:grid-cols-3">
            {[1, 2, 3].map(n => (
              <div key={n} className="border-t border-paper/20 pt-6">
                <span className="font-serif text-[13px] italic text-paper/50">
                  {String(n).padStart(2, "0")}
                </span>
                <h3 className="mt-2 font-serif text-xl font-semibold">
                  {t(`manifesto.${n}.t` as DictKey)}
                </h3>
                <p className="mt-3 text-[13.5px] leading-relaxed text-paper/70">
                  {t(`manifesto.${n}.d` as DictKey)}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Footer ───────────────────────────────────────────── */}
      <footer className="hairline-t">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-10 text-[12px] text-ink-3 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-6 w-6 items-center justify-center bg-ink font-serif text-[13px] font-bold text-paper">
              辩
            </span>
            <span>{t("footer.line")}</span>
          </div>
          <span className="uppercase tracking-[0.2em]">
            {t("footer.right")}
          </span>
        </div>
      </footer>
    </div>
  );
}

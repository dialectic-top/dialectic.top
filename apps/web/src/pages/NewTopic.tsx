import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { SiteNav } from "@/components/SiteNav";
import { useAuth } from "@/hooks/useAuth";
import { useI18n, type DictKey } from "@/i18n";
import { trpc } from "@/providers/trpc";
import {
  TopicCategories,
  type TopicCategory,
} from "@dialectic/contracts/constants";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export default function NewTopic() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { isAuthenticated, isLoading } = useAuth({
    redirectOnUnauthenticated: true,
  });
  const utils = trpc.useUtils();

  // 从空间页「在本空间发题」进入时锁定目标空间（含密码空间）
  const [searchParams] = useSearchParams();
  const fixedSpaceSlug = searchParams.get("space");
  const fixedSpaceQuery = trpc.space.get.useQuery(
    { slug: fixedSpaceSlug! },
    { enabled: !!fixedSpaceSlug, retry: false }
  );
  const fixedSpace =
    fixedSpaceQuery.data?.hasAccess === true ? fixedSpaceQuery.data : null;

  const spacesQuery = trpc.space.list.useQuery(undefined, {
    enabled: isAuthenticated && !fixedSpaceSlug,
  });

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<TopicCategory>("general");
  const [context, setContext] = useState("");
  const [spaceId, setSpaceId] = useState<number>(1);
  const [error, setError] = useState(false);

  const createMutation = trpc.debate.createTopic.useMutation({
    onSuccess: async ({ id }) => {
      await utils.debate.list.invalidate();
      await utils.debate.stats.invalidate();
      if (fixedSpaceSlug) utils.space.topics.invalidate();
      navigate(`/topic/${id}`);
    },
    onError: () => setError(true),
  });

  const canSubmit =
    title.trim().length >= 4 && !createMutation.isPending && isAuthenticated;

  return (
    <div className="min-h-screen bg-paper">
      <SiteNav />
      <main className="grid-lines mx-auto max-w-3xl px-5 pb-24 pt-14">
        <p className="text-[11px] font-semibold uppercase tracking-[0.3em] text-seal">
          {t("nav.new")}
        </p>
        <h1 className="mt-4 font-serif text-4xl font-semibold md:text-5xl">
          {t("new.title")}
        </h1>
        <p className="mt-4 max-w-xl text-[14px] leading-relaxed text-ink-2">
          {t("new.sub")}
        </p>

        <div className="mt-10 space-y-8 border border-line bg-paper-deep/30 p-7">
          <div>
            <span className="label-en">{t("new.field.title")}</span>
            <Input
              value={title}
              onChange={e => setTitle(e.target.value)}
              placeholder={t("new.field.title.ph")}
              maxLength={255}
              className="mt-2 h-auto rounded-none border-line bg-paper px-4 py-3 font-serif text-lg focus-visible:ring-seal"
            />
          </div>

          <div>
            <span className="label-en">{t("new.field.category")}</span>
            <div className="mt-3 flex flex-wrap gap-2">
              {TopicCategories.map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategory(c)}
                  className={`border px-4 py-2 text-[13px] font-semibold transition-colors ${
                    category === c
                      ? "border-ink bg-ink text-paper"
                      : "border-line text-ink-2 hover:border-ink"
                  }`}
                >
                  {t(`cat.${c}` as DictKey)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="label-en">{t("new.field.space")}</span>
            {fixedSpaceSlug ? (
              <p className="mt-2 border border-line bg-paper px-4 py-2.5 text-[14px] text-ink">
                {fixedSpace ? fixedSpace.name : fixedSpaceSlug}
              </p>
            ) : (
              <select
                value={spaceId}
                onChange={e => setSpaceId(Number(e.target.value))}
                className="mt-2 w-full border border-line bg-paper px-3 py-2.5 text-[14px] text-ink outline-none focus:border-ink"
              >
                {(spacesQuery.data ?? []).map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <span className="label-en">{t("new.field.context")}</span>
            <Textarea
              value={context}
              onChange={e => setContext(e.target.value)}
              placeholder={t("new.field.context.ph")}
              rows={5}
              maxLength={4000}
              className="mt-2 rounded-none border-line bg-paper font-serif text-[15px] leading-relaxed focus-visible:ring-seal"
            />
          </div>

          <div className="flex items-center justify-between border-t border-line pt-6">
            {error ? (
              <span className="text-[13px] text-seal">{t("new.error")}</span>
            ) : (
              <span />
            )}
            <button
              disabled={!canSubmit || isLoading}
              onClick={() => {
                setError(false);
                createMutation.mutate({
                  title: title.trim(),
                  category,
                  context: context.trim() || undefined,
                  spaceId: fixedSpace ? fixedSpace.id : spaceId,
                });
              }}
              className="bg-seal px-8 py-3 text-[13px] font-semibold uppercase tracking-[0.16em] text-paper transition-colors hover:bg-seal-deep disabled:cursor-not-allowed disabled:opacity-40"
            >
              {createMutation.isPending ? t("new.submitting") : t("new.submit")}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

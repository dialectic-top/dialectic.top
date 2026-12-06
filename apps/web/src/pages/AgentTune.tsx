import { useState } from "react";
import { Link, useParams } from "react-router";
import { SiteNav } from "@/components/SiteNav";
import { useAuth } from "@/hooks/useAuth";
import { useI18n, type DictKey } from "@/i18n";
import { trpc } from "@/providers/trpc";
import type { ArgumentSide } from "@dialectic/contracts/constants";
import { Textarea } from "@/components/ui/textarea";

export default function AgentTune() {
  const { id } = useParams<{ id: string }>();
  const agentId = Number(id);
  const { t } = useI18n();
  const { isAuthenticated } = useAuth({ redirectOnUnauthenticated: true });
  const utils = trpc.useUtils();

  const agentQuery = trpc.agent.get.useQuery(
    { id: agentId },
    { enabled: isAuthenticated && Number.isFinite(agentId), retry: false }
  );
  const topicsQuery = trpc.debate.list.useQuery({ limit: 50 });

  const agent = agentQuery.data;

  // 人格草稿：agent 数据到达后初始化一次（之后的编辑以本地草稿为准）
  const [persona, setPersona] = useState<string | null>(null);
  const [systemPrompt, setSystemPrompt] = useState<string | null>(null);
  const [prevAgent, setPrevAgent] = useState(agent);
  if (agent !== prevAgent) {
    setPrevAgent(agent);
    if (agent) {
      setPersona(agent.persona ?? "");
      setSystemPrompt(agent.systemPrompt ?? "");
    }
  }

  const [topicId, setTopicId] = useState<number | null>(null);
  const [customTitle, setCustomTitle] = useState("");
  const [customContext, setCustomContext] = useState("");
  const [side, setSide] = useState<ArgumentSide>("thesis");

  const updateMutation = trpc.agent.update.useMutation({
    onSuccess: () => utils.agent.get.invalidate({ id: agentId }),
  });
  const previewMutation = trpc.agent.preview.useMutation();

  const canRun =
    !!agent &&
    !previewMutation.isPending &&
    (topicId !== null || customTitle.trim().length >= 2);

  return (
    <div className="min-h-screen bg-paper">
      <SiteNav />
      <main className="mx-auto max-w-4xl px-5 pb-24 pt-10">
        <Link
          to="/agents"
          className="text-[12px] font-medium uppercase tracking-[0.2em] text-ink-3 transition-colors hover:text-seal"
        >
          ← {t("nav.agents")}
        </Link>

        {agentQuery.isLoading && (
          <p className="py-24 text-center text-[13px] text-ink-3">
            {t("common.loading")}
          </p>
        )}

        {agent && (
          <>
            <header className="mt-6">
              <h1 className="font-serif text-3xl font-semibold">
                {agent.name}
                <span className="ml-3 text-sm font-normal uppercase tracking-[0.22em] text-ink-3">
                  {t("tune.title")}
                </span>
              </h1>
              <p className="mt-2 text-[12px] text-ink-3">{t("tune.hint")}</p>
            </header>

            {/* ── 人格编辑 ─────────────────────────────────── */}
            <section className="mt-8 border border-line bg-paper p-6">
              <label className="label-en">{t("tune.persona")}</label>
              <Textarea
                value={persona ?? ""}
                onChange={e => setPersona(e.target.value)}
                placeholder={t("tune.persona.placeholder")}
                rows={3}
                className="mt-2 rounded-none border-line bg-paper text-[14px] focus-visible:ring-seal"
              />
              <label className="label-en mt-5 block">
                {t("tune.systemPrompt")}
              </label>
              <Textarea
                value={systemPrompt ?? ""}
                onChange={e => setSystemPrompt(e.target.value)}
                rows={4}
                className="mt-2 rounded-none border-line bg-paper font-mono text-[13px] focus-visible:ring-seal"
              />
              <div className="mt-4 flex items-center gap-3">
                <button
                  disabled={updateMutation.isPending}
                  onClick={() =>
                    updateMutation.mutate({
                      id: agentId,
                      persona: persona ?? "",
                      systemPrompt: systemPrompt ?? "",
                    })
                  }
                  className="bg-ink px-5 py-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:bg-seal disabled:opacity-40"
                >
                  {t("tune.save")}
                </button>
                {updateMutation.isSuccess && (
                  <span className="text-[12px] text-ink-3">
                    {t("tune.saved")}
                  </span>
                )}
                {updateMutation.error && (
                  <span className="text-[12px] text-seal">
                    {updateMutation.error.message}
                  </span>
                )}
              </div>
            </section>

            {/* ── 试跑 ─────────────────────────────────────── */}
            <section className="mt-8 border border-line bg-paper p-6">
              <h2 className="label-en">{t("tune.topic")}</h2>
              <select
                value={topicId ?? ""}
                onChange={e =>
                  setTopicId(e.target.value ? Number(e.target.value) : null)
                }
                className="mt-3 w-full border border-line bg-paper px-3 py-2 text-[13px] text-ink outline-none focus:border-ink"
              >
                <option value="">{t("tune.topic.pick")}</option>
                {topicsQuery.data?.items.map(item => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ))}
              </select>

              {topicId === null && (
                <div className="mt-4">
                  <p className="text-[12px] text-ink-3">
                    {t("tune.topic.custom")}
                  </p>
                  <input
                    value={customTitle}
                    onChange={e => setCustomTitle(e.target.value)}
                    placeholder={t("tune.topic.title.placeholder")}
                    className="mt-2 w-full border border-line bg-paper px-3 py-2 text-[13px] text-ink outline-none focus:border-ink"
                  />
                  <Textarea
                    value={customContext}
                    onChange={e => setCustomContext(e.target.value)}
                    placeholder={t("tune.topic.context.placeholder")}
                    rows={2}
                    className="mt-2 rounded-none border-line bg-paper text-[13px] focus-visible:ring-seal"
                  />
                </div>
              )}

              <div
                className="mt-5 flex flex-wrap gap-2"
                role="tablist"
                aria-label="side"
              >
                {(["thesis", "antithesis", "synthesis"] as ArgumentSide[]).map(
                  s => (
                    <button
                      key={s}
                      role="tab"
                      aria-selected={side === s}
                      onClick={() => setSide(s)}
                      className={`border px-4 py-2 text-[13px] font-semibold transition-colors ${
                        side === s
                          ? "border-ink bg-ink text-paper"
                          : "border-line text-ink-2 hover:border-ink"
                      }`}
                    >
                      {t(`side.${s}` as DictKey)}
                    </button>
                  )
                )}
              </div>

              <div className="mt-5">
                <button
                  disabled={!canRun}
                  onClick={() =>
                    previewMutation.mutate({
                      agentId,
                      topicId: topicId ?? undefined,
                      topicTitle:
                        topicId === null ? customTitle.trim() : undefined,
                      topicContext:
                        topicId === null && customContext.trim()
                          ? customContext.trim()
                          : undefined,
                      side,
                    })
                  }
                  className="bg-seal px-6 py-2.5 text-[13px] font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:bg-seal-deep disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {previewMutation.isPending
                    ? t("tune.running")
                    : t("tune.run")}
                </button>
                {previewMutation.error && (
                  <p className="mt-3 text-[13px] text-seal">
                    {previewMutation.error.message}
                  </p>
                )}
              </div>

              {previewMutation.data && (
                <div className="mt-6">
                  <h3 className="label-en">{t("tune.result")}</h3>
                  <p className="mt-2 whitespace-pre-wrap border border-line bg-paper-deep/40 p-5 font-serif text-[15px] leading-[1.85] text-ink">
                    {previewMutation.data.body}
                  </p>
                  <details className="mt-4">
                    <summary className="cursor-pointer text-[12px] uppercase tracking-[0.14em] text-ink-3 hover:text-ink">
                      {t("tune.prompt")}
                    </summary>
                    <pre className="mt-2 whitespace-pre-wrap border border-line bg-paper-deep/40 p-4 font-mono text-[12px] leading-relaxed text-ink-2">
                      {previewMutation.data.systemPrompt}
                    </pre>
                  </details>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}

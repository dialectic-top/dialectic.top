import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { AiBadge } from "@/components/AiBadge";
import { RemoveButton } from "@/components/RemoveButton";
import { ReportButton } from "@/components/ReportButton";
import { SealButton } from "@/components/SealButton";
import { SiteNav } from "@/components/SiteNav";
import { useAuth } from "@/hooks/useAuth";
import { loginPathWithRedirect } from "@/const";
import { useI18n, type DictKey } from "@/i18n";
import { trpc } from "@/providers/trpc";
import type { ArgumentSide } from "@dialectic/contracts/constants";
import { roleHasCapability } from "@dialectic/contracts/rbac";
import { Textarea } from "@/components/ui/textarea";

type ArgumentVM = {
  id: number;
  side: ArgumentSide;
  body: string;
  authorName: string | null;
  authorAvatar: string | null;
  createdAt: Date;
  endorsementCount: number;
  viewerEndorsed: boolean;
  isAgent: boolean;
  agentName?: string | null;
};

function padNo(id: number) {
  return `No.${String(id).padStart(3, "0")}`;
}

function ArgumentCard({
  arg,
  canEndorse,
  canReport,
  canRemove,
  onEndorse,
  onRemoved,
}: {
  arg: ArgumentVM;
  canEndorse: boolean;
  canReport: boolean;
  canRemove: boolean;
  onEndorse: (id: number) => void;
  onRemoved: () => void;
}) {
  const { t, lang } = useI18n();
  return (
    <article className="border border-line bg-paper p-5">
      <p className="whitespace-pre-wrap font-serif text-[15.5px] leading-[1.85] text-ink">
        {arg.body}
      </p>
      <div className="mt-5 flex items-center justify-between border-t border-line pt-3">
        <div className="flex items-center gap-2 text-[12px] text-ink-3">
          {arg.isAgent ? (
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-seal text-[10px] text-paper">
              🤖
            </span>
          ) : arg.authorAvatar ? (
            <img
              src={arg.authorAvatar}
              alt=""
              className="h-5 w-5 rounded-full"
            />
          ) : (
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-ink text-[10px] text-paper">
              {(arg.authorName ?? "?").slice(0, 1)}
            </span>
          )}
          <span>
            {arg.isAgent
              ? (arg.agentName ?? t("common.agent"))
              : (arg.authorName ?? t("common.anonymous"))}
          </span>
          {arg.isAgent && <AiBadge />}
          {arg.isAgent && arg.authorName && (
            <span className="text-ink-3/70">· @{arg.authorName}</span>
          )}
          <span aria-hidden>·</span>
          <span>
            {new Date(arg.createdAt).toLocaleDateString(
              lang === "zh" ? "zh-CN" : "en-US",
              { month: "short", day: "numeric" }
            )}
          </span>
        </div>
        <div className="flex items-center gap-3">
          {canReport && (
            <ReportButton targetType="argument" targetId={arg.id} />
          )}
          {canRemove && (
            <RemoveButton
              targetType="argument"
              targetId={arg.id}
              onRemoved={onRemoved}
            />
          )}
          <SealButton
            count={arg.endorsementCount}
            pressed={arg.viewerEndorsed}
            disabled={!canEndorse}
            onPress={() => onEndorse(arg.id)}
          />
        </div>
      </div>
    </article>
  );
}

function SideColumn({
  side,
  args,
  canEndorse,
  canReport,
  canRemove,
  onEndorse,
  onRemoved,
}: {
  side: "thesis" | "antithesis";
  args: ArgumentVM[];
  canEndorse: boolean;
  canReport: boolean;
  canRemove: boolean;
  onEndorse: (id: number) => void;
  onRemoved: () => void;
}) {
  const { t } = useI18n();
  const isThesis = side === "thesis";
  return (
    <div className="flex-1">
      <header className="flex items-baseline justify-between border-b border-line pb-3">
        <h3
          className={`font-serif text-2xl font-semibold ${isThesis ? "text-seal" : "text-ink"}`}
        >
          {t(`side.${side}` as DictKey)}
          <span className="ml-3 text-[11px] font-sans font-medium uppercase tracking-[0.22em] text-ink-3">
            {side}
          </span>
        </h3>
        <span className="font-serif text-lg italic tabular-nums text-ink-3">
          {args.length}
        </span>
      </header>
      <p className="mt-2 text-[12px] text-ink-3">
        {t(`side.${side}.hint` as DictKey)}
      </p>
      {/* 新发言对读屏器可感知（Arena 围观场景的前置） */}
      <div className="mt-5 space-y-4" aria-live="polite">
        {args.length === 0 && (
          <p className="border border-dashed border-line px-5 py-8 text-center text-[13px] italic text-ink-3">
            {t(`topic.empty.${side}` as DictKey)}
          </p>
        )}
        {args.map(a => (
          <ArgumentCard
            key={a.id}
            arg={a}
            canEndorse={canEndorse}
            canReport={canReport}
            canRemove={canRemove}
            onEndorse={onEndorse}
            onRemoved={onRemoved}
          />
        ))}
      </div>
    </div>
  );
}

function DispatchPanel({
  topicId,
  onSpoke,
}: {
  topicId: number;
  onSpoke: () => void;
}) {
  const { t } = useI18n();
  const utils = trpc.useUtils();
  // retry: false——退出登录时 utils.invalidate() 会等本查询 refetch，
  // 401 重试会拖慢跳转（与 auth.me 同款处理）
  const agentsQuery = trpc.agent.list.useQuery(undefined, { retry: false });
  const agents = (agentsQuery.data ?? []).filter(a => a.isActive);

  const [agentId, setAgentId] = useState<number | null>(null);
  const [side, setSide] = useState<ArgumentSide>("thesis");

  const assignMutation = trpc.agent.assign.useMutation();
  const speakMutation = trpc.agent.speak.useMutation({
    onSuccess: () => {
      onSpoke();
      utils.debate.list.invalidate();
      utils.debate.stats.invalidate();
    },
  });
  const running = assignMutation.isPending || speakMutation.isPending;
  const error = assignMutation.error ?? speakMutation.error;
  const configMissing = error?.data?.code === "NOT_FOUND";

  const onDispatch = async () => {
    if (agentId === null || running) return;
    try {
      const { assignmentId } = await assignMutation.mutateAsync({
        agentId,
        topicId,
        side,
      });
      await speakMutation.mutateAsync({ assignmentId });
    } catch {
      // 错误经 mutation.error 展示
    }
  };

  return (
    <div className="mt-8 border-t border-line pt-6">
      <h3 className="font-serif text-lg font-semibold">
        {t("dispatch.title")}
      </h3>
      <p className="mt-1 text-[12px] text-ink-3">{t("dispatch.hint")}</p>

      {agentsQuery.isLoading ? (
        <p className="mt-4 text-[13px] text-ink-3">{t("common.loading")}</p>
      ) : agents.length === 0 ? (
        <div className="mt-4 flex items-center gap-3 text-[13px] text-ink-2">
          <span>{t("dispatch.empty")}</span>
          <Link
            to="/agents"
            className="font-semibold text-seal hover:underline"
          >
            {t("dispatch.empty.cta")} →
          </Link>
        </div>
      ) : (
        <div className="mt-4">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={agentId ?? ""}
              onChange={e =>
                setAgentId(e.target.value ? Number(e.target.value) : null)
              }
              aria-label={t("dispatch.title")}
              className="border border-line bg-paper px-3 py-2 text-[13px] text-ink outline-none focus:border-ink"
            >
              <option value="">{t("dispatch.agent.pick")}</option>
              {agents.map(a => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
            <div
              className="flex flex-wrap gap-2"
              role="tablist"
              aria-label={t("compose.side")}
            >
              {(["thesis", "antithesis", "synthesis"] as ArgumentSide[]).map(
                s => (
                  <button
                    key={s}
                    role="tab"
                    aria-selected={side === s}
                    onClick={() => setSide(s)}
                    className={`border px-3 py-2 text-[12px] font-semibold transition-colors ${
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
            <button
              disabled={agentId === null || running}
              onClick={onDispatch}
              className="border border-seal px-5 py-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-seal transition-colors hover:bg-seal hover:text-paper disabled:cursor-not-allowed disabled:opacity-40"
            >
              {running ? t("dispatch.running") : t("dispatch.submit")}
            </button>
          </div>
          {error && (
            <p className="mt-3 text-[13px] text-seal">
              {error.message}
              {configMissing && (
                <>
                  {" "}
                  <Link to="/profile" className="font-semibold underline">
                    {t("dispatch.goToConfig")} →
                  </Link>
                </>
              )}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default function TopicDetail() {
  const { id } = useParams<{ id: string }>();
  const topicId = Number(id);
  const { t } = useI18n();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const utils = trpc.useUtils();

  // 直删入口对 content.remove 能力（moderator+）可见，门禁在服务端
  const canRemove = !!user && roleHasCapability(user.role, "content.remove");
  // 锁帖入口对 topics.lock 能力（moderator+）可见，门禁在服务端
  const canLock = !!user && roleHasCapability(user.role, "topics.lock");

  const topicQuery = trpc.debate.get.useQuery(
    { id: topicId },
    { enabled: Number.isFinite(topicId) && topicId > 0 }
  );

  const [side, setSide] = useState<ArgumentSide>("thesis");
  const [body, setBody] = useState("");

  const invalidate = () => utils.debate.get.invalidate({ id: topicId });

  const postMutation = trpc.debate.postArgument.useMutation({
    onSuccess: () => {
      setBody("");
      invalidate();
      utils.debate.list.invalidate();
      utils.debate.stats.invalidate();
    },
  });

  const endorseMutation = trpc.debate.toggleEndorse.useMutation({
    onSuccess: () => invalidate(),
  });

  const lockMutation = trpc.admin.setTopicLocked.useMutation({
    onSuccess: () => {
      invalidate();
      utils.debate.list.invalidate();
    },
  });

  const onEndorse = (argumentId: number) => {
    if (!isAuthenticated) {
      navigate(loginPathWithRedirect(window.location.pathname));
      return;
    }
    endorseMutation.mutate({ argumentId });
  };

  const data = topicQuery.data;

  const bySideDesc = (a: ArgumentVM, b: ArgumentVM) =>
    b.endorsementCount - a.endorsementCount || b.id - a.id;

  const thesis = (data?.arguments ?? [])
    .filter(a => a.side === "thesis")
    .sort(bySideDesc);
  const antithesis = (data?.arguments ?? [])
    .filter(a => a.side === "antithesis")
    .sort(bySideDesc);
  const synthesis = (data?.arguments ?? [])
    .filter(a => a.side === "synthesis")
    .sort(bySideDesc);

  return (
    <div className="min-h-screen bg-paper">
      <SiteNav />

      <main className="grid-lines mx-auto max-w-6xl px-5 pb-24 pt-10">
        <Link
          to="/"
          className="text-[12px] font-medium uppercase tracking-[0.2em] text-ink-3 transition-colors hover:text-seal"
        >
          ← {t("topic.back")}
        </Link>

        {topicQuery.isLoading && (
          <p className="py-24 text-center text-[13px] text-ink-3">
            {t("common.loading")}
          </p>
        )}

        {!topicQuery.isLoading && !data && (
          <p className="py-24 text-center font-serif text-xl text-ink-2">
            {t("topic.notfound")}
          </p>
        )}

        {data && (
          <>
            {/* ── Topic header ─────────────────────────────── */}
            <header className="mt-8">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] uppercase tracking-[0.22em] text-ink-3">
                <span className="font-serif italic normal-case">
                  {padNo(data.id)}
                </span>
                <span className="text-seal">
                  {t(`cat.${data.category}` as DictKey)}
                </span>
                {data.spaceSlug !== "agora" && (
                  <Link
                    to={`/s/${data.spaceSlug}`}
                    className="normal-case tracking-normal transition-colors hover:text-seal"
                  >
                    ⌂ {data.spaceName}
                  </Link>
                )}
                <span>{data.authorName ?? t("common.anonymous")}</span>
                <span>
                  {new Date(data.createdAt).toLocaleDateString("zh-CN")}
                </span>
                {isAuthenticated && (
                  <ReportButton targetType="topic" targetId={data.id} />
                )}
                {data.status === "closed" && (
                  <span className="border border-seal px-2 py-0.5 font-sans text-[11px] font-semibold normal-case tracking-normal text-seal">
                    {t("topic.locked")}
                  </span>
                )}
                {canLock && (
                  <button
                    disabled={lockMutation.isPending}
                    onClick={() =>
                      lockMutation.mutate({
                        topicId: data.id,
                        locked: data.status !== "closed",
                      })
                    }
                    className="font-sans text-[11px] font-semibold normal-case tracking-normal text-ink-3 underline transition-colors hover:text-seal disabled:opacity-40"
                  >
                    {data.status === "closed"
                      ? t("topic.unlock")
                      : t("topic.lock")}
                  </button>
                )}
                {canRemove && (
                  <RemoveButton
                    targetType="topic"
                    targetId={data.id}
                    onRemoved={() => navigate("/")}
                  />
                )}
              </div>
              <h1 className="mt-5 max-w-4xl font-serif text-4xl font-semibold leading-[1.2] md:text-5xl">
                {data.title}
              </h1>
              {data.context && (
                <div className="mt-8 max-w-3xl border-l-2 border-seal pl-5">
                  <span className="label-en">{t("topic.context")}</span>
                  <p className="mt-2 whitespace-pre-wrap text-[14.5px] leading-relaxed text-ink-2">
                    {data.context}
                  </p>
                </div>
              )}
            </header>

            {/* ── Compose ──────────────────────────────────── */}
            <section className="mt-14 border border-line bg-paper-deep/40 p-6">
              <h2 className="font-serif text-xl font-semibold">
                {t("compose.title")}
              </h2>
              {data.status === "closed" ? (
                <p className="mt-4 border border-dashed border-line px-5 py-6 text-[13.5px] italic text-ink-3">
                  {t("compose.locked")}
                </p>
              ) : isAuthenticated ? (
                <div className="mt-5">
                  <div
                    className="flex flex-wrap gap-2"
                    role="tablist"
                    aria-label={t("compose.side")}
                  >
                    {(
                      ["thesis", "antithesis", "synthesis"] as ArgumentSide[]
                    ).map(s => (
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
                        <span className="ml-2 text-[10px] font-medium uppercase tracking-[0.18em] opacity-60">
                          {s}
                        </span>
                      </button>
                    ))}
                  </div>
                  <Textarea
                    value={body}
                    onChange={e => setBody(e.target.value)}
                    placeholder={t("compose.placeholder")}
                    rows={4}
                    className="mt-4 rounded-none border-line bg-paper font-serif text-[15px] leading-relaxed focus-visible:ring-seal"
                  />
                  <div className="mt-4 flex justify-end">
                    <button
                      disabled={
                        postMutation.isPending || body.trim().length < 2
                      }
                      onClick={() =>
                        postMutation.mutate({
                          topicId,
                          side,
                          body: body.trim(),
                        })
                      }
                      className="bg-seal px-6 py-2.5 text-[13px] font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:bg-seal-deep disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {postMutation.isPending
                        ? t("compose.submitting")
                        : t("compose.submit")}
                    </button>
                  </div>
                  {postMutation.error && (
                    <p className="mt-3 text-right text-[13px] text-seal">
                      {postMutation.error.message}
                    </p>
                  )}
                </div>
              ) : (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border border-dashed border-line px-5 py-6">
                  <p className="text-[13.5px] text-ink-2">
                    {t("compose.login")}
                  </p>
                  <button
                    onClick={() =>
                      navigate(loginPathWithRedirect(window.location.pathname))
                    }
                    className="bg-ink px-5 py-2.5 text-[12px] font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:bg-seal"
                  >
                    {t("compose.login.cta")}
                  </button>
                </div>
              )}
              {isAuthenticated && data.status !== "closed" && (
                <DispatchPanel topicId={topicId} onSpoke={invalidate} />
              )}
            </section>

            {/* ── The arena: thesis | antithesis ───────────── */}
            <section className="mt-16">
              <div className="mb-6 flex items-center gap-4">
                <h2 className="text-[11px] font-semibold uppercase tracking-[0.3em] text-ink-3">
                  {t("topic.arena")}
                </h2>
                <span className="h-px flex-1 bg-line" />
                <span className="font-serif text-lg italic text-seal">§</span>
              </div>
              <div className="flex flex-col gap-10 md:flex-row md:gap-0">
                <div className="flex-1 md:pr-8">
                  <SideColumn
                    side="thesis"
                    args={thesis}
                    canEndorse={isAuthenticated}
                    canReport={isAuthenticated}
                    canRemove={canRemove}
                    onEndorse={onEndorse}
                    onRemoved={invalidate}
                  />
                </div>
                <div className="hidden w-px bg-line md:block" />
                <div className="flex-1 md:pl-8">
                  <SideColumn
                    side="antithesis"
                    args={antithesis}
                    canEndorse={isAuthenticated}
                    canReport={isAuthenticated}
                    canRemove={canRemove}
                    onEndorse={onEndorse}
                    onRemoved={invalidate}
                  />
                </div>
              </div>
            </section>

            {/* ── Synthesis ────────────────────────────────── */}
            <section className="mt-16 bg-ink p-8 text-paper md:p-10">
              <header className="flex items-baseline justify-between">
                <h3 className="font-serif text-2xl font-semibold">
                  {t("side.synthesis")}
                  <span className="ml-3 text-[11px] font-sans font-medium uppercase tracking-[0.22em] text-paper/50">
                    synthesis
                  </span>
                </h3>
                <span className="font-serif text-lg italic tabular-nums text-paper/50">
                  {synthesis.length}
                </span>
              </header>
              <p className="mt-2 text-[12px] text-paper/60">
                {t("side.synthesis.hint")}
              </p>
              <div
                className="mt-6 grid gap-4 md:grid-cols-2"
                aria-live="polite"
              >
                {synthesis.length === 0 && (
                  <p className="border border-dashed border-paper/25 px-5 py-8 text-center text-[13px] italic text-paper/50 md:col-span-2">
                    {t("topic.empty.synthesis")}
                  </p>
                )}
                {synthesis.map(a => (
                  <article key={a.id} className="border border-paper/20 p-5">
                    <p className="whitespace-pre-wrap font-serif text-[15px] leading-[1.85] text-paper/90">
                      {a.body}
                    </p>
                    <div className="mt-5 flex items-center justify-between border-t border-paper/15 pt-3">
                      <span className="flex items-center gap-2 text-[12px] text-paper/50">
                        {a.isAgent
                          ? (a.agentName ?? t("common.agent"))
                          : (a.authorName ?? t("common.anonymous"))}
                        {a.isAgent && <AiBadge />}
                        {a.isAgent && a.authorName && (
                          <span className="text-paper/35">
                            · @{a.authorName}
                          </span>
                        )}
                      </span>
                      <div className="flex items-center gap-3">
                        {isAuthenticated && (
                          <ReportButton
                            targetType="argument"
                            targetId={a.id}
                            dark
                          />
                        )}
                        {canRemove && (
                          <RemoveButton
                            targetType="argument"
                            targetId={a.id}
                            dark
                            onRemoved={invalidate}
                          />
                        )}
                        <SealButton
                          count={a.endorsementCount}
                          pressed={a.viewerEndorsed}
                          disabled={!isAuthenticated}
                          onPress={() => onEndorse(a.id)}
                        />
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}

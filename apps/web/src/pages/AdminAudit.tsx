import { SiteNav } from "@/components/SiteNav";
import { useAuth } from "@/hooks/useAuth";
import { useI18n, type DictKey } from "@/i18n";
import { trpc } from "@/providers/trpc";
import { roleHasCapability } from "@dialectic/contracts/rbac";

type T = (key: DictKey) => string;

function actionLabel(action: string, t: T): string {
  switch (action) {
    case "users.setRole":
      return t("admin.audit.action.users.setRole");
    case "users.setQuota":
      return t("admin.audit.action.users.setQuota");
    case "content.remove":
      return t("admin.audit.action.content.remove");
    default:
      return action;
  }
}

/** 解析 detail JSON；非 JSON 的历史数据返回 null，由调用方按原文展示 */
function parseDetail(detail: string): Record<string, unknown> | null {
  try {
    const d = JSON.parse(detail) as unknown;
    return d && typeof d === "object" ? (d as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** detail 是 JSON 文本：角色/配额渲染 from → to，直删渲染内容快照 */
function DetailView({
  action,
  detail,
}: {
  action: string;
  detail: string | null;
}) {
  const { t } = useI18n();
  if (!detail) return null;
  const d = parseDetail(detail);

  if (
    d &&
    (action === "users.setRole" || action === "users.setQuota") &&
    "from" in d &&
    "to" in d
  ) {
    const fmt = (v: unknown) =>
      action === "users.setRole" && typeof v === "string"
        ? t(`admin.role.${v}` as DictKey)
        : String(v);
    return (
      <p className="mt-1 text-[12px] text-ink-2">
        {fmt(d.from)} → {fmt(d.to)}
      </p>
    );
  }
  if (d && action === "content.remove" && typeof d.snapshot === "string") {
    return (
      <p className="mt-1 border-l-2 border-line pl-3 text-[12px] italic text-ink-3">
        {d.snapshot}
      </p>
    );
  }
  return <p className="mt-1 break-all text-[12px] text-ink-3">{detail}</p>;
}

export default function AdminAudit() {
  const { t, lang } = useI18n();
  const { user, isAuthenticated, isLoading } = useAuth();

  const canView =
    isAuthenticated && !!user && roleHasCapability(user.role, "audit.view");

  const logsQuery = trpc.admin.auditLogs.useInfiniteQuery(
    { limit: 20 },
    {
      enabled: canView,
      retry: false,
      getNextPageParam: lastPage => lastPage.nextCursor ?? undefined,
    }
  );

  const items = logsQuery.data?.pages.flatMap(p => p.items) ?? [];

  return (
    <div className="min-h-screen bg-paper">
      <SiteNav />
      <main className="mx-auto max-w-6xl px-5 pb-24 pt-10">
        <h1 className="font-serif text-3xl font-semibold">
          {t("admin.audit")}
        </h1>

        {isLoading ? null : !canView ? (
          <p className="mt-10 border border-dashed border-line px-5 py-12 text-center text-[13px] text-ink-3">
            {t("admin.forbidden")}
          </p>
        ) : logsQuery.isLoading ? (
          <p className="py-24 text-center text-[13px] text-ink-3">
            {t("common.loading")}
          </p>
        ) : items.length === 0 ? (
          <p className="mt-10 border border-dashed border-line px-5 py-12 text-center text-[13px] italic text-ink-3">
            {t("admin.audit.empty")}
          </p>
        ) : (
          <div className="mt-8 space-y-3">
            {items.map(log => (
              <article key={log.id} className="border border-line bg-paper p-4">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] uppercase tracking-[0.18em] text-ink-3">
                  <span className="text-seal">
                    {actionLabel(log.action, t)}
                  </span>
                  <span>
                    {t("admin.audit.actor")}:{" "}
                    {log.actorName ?? `#${log.actorId ?? "?"}`}
                  </span>
                  <span>
                    {t("admin.target")}: {log.targetType ?? "-"} #
                    {log.targetId ?? "-"}
                  </span>
                  <span>
                    {new Date(log.createdAt).toLocaleString(
                      lang === "zh" ? "zh-CN" : "en-US"
                    )}
                  </span>
                </div>
                <DetailView action={log.action} detail={log.detail} />
              </article>
            ))}
          </div>
        )}

        {logsQuery.hasNextPage && (
          <div className="mt-6 text-center">
            <button
              disabled={logsQuery.isFetchingNextPage}
              onClick={() => logsQuery.fetchNextPage()}
              className="border border-line px-4 py-1.5 text-[12px] font-semibold uppercase tracking-[0.14em] text-ink-2 transition-colors hover:border-ink disabled:opacity-40"
            >
              {t("admin.users.loadMore")}
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

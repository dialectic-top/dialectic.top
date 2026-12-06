import { SiteNav } from "@/components/SiteNav";
import { useAuth } from "@/hooks/useAuth";
import { useI18n } from "@/i18n";
import { trpc } from "@/providers/trpc";
import { roleHasCapability } from "@dialectic/contracts/rbac";

export default function AdminReports() {
  const { t, lang } = useI18n();
  const { user, isAuthenticated, isLoading } = useAuth();
  const utils = trpc.useUtils();

  // reports.view 能力对 moderator 开放（docs/rbac-design.md）
  const isAdmin =
    isAuthenticated && !!user && roleHasCapability(user.role, "reports.view");

  const reportsQuery = trpc.admin.reports.useQuery(
    { status: "pending" },
    { enabled: isAdmin, retry: false }
  );

  const resolveMutation = trpc.admin.resolveReport.useMutation({
    onSuccess: () => utils.admin.reports.invalidate(),
  });

  return (
    <div className="min-h-screen bg-paper">
      <SiteNav />
      <main className="mx-auto max-w-6xl px-5 pb-24 pt-10">
        <h1 className="font-serif text-3xl font-semibold">
          {t("admin.reports")}
        </h1>

        {isLoading ? null : !isAdmin ? (
          <p className="mt-10 border border-dashed border-line px-5 py-12 text-center text-[13px] text-ink-3">
            {t("admin.forbidden")}
          </p>
        ) : reportsQuery.isLoading ? (
          <p className="py-24 text-center text-[13px] text-ink-3">
            {t("common.loading")}
          </p>
        ) : (reportsQuery.data?.length ?? 0) === 0 ? (
          <p className="mt-10 border border-dashed border-line px-5 py-12 text-center text-[13px] italic text-ink-3">
            {t("admin.reports.empty")}
          </p>
        ) : (
          <div className="mt-8 space-y-4">
            {reportsQuery.data?.map(r => (
              <article key={r.id} className="border border-line bg-paper p-5">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] uppercase tracking-[0.18em] text-ink-3">
                  <span className="text-seal">
                    {t(`admin.status.${r.status}` as const)}
                  </span>
                  <span>
                    {t("admin.reporter")}: {r.reporterName ?? "?"}
                  </span>
                  <span>
                    {t("admin.target")}: {r.targetType} #{r.targetId}
                  </span>
                  <span>
                    {new Date(r.createdAt).toLocaleDateString(
                      lang === "zh" ? "zh-CN" : "en-US"
                    )}
                  </span>
                </div>
                <p className="mt-3 text-[14px] font-semibold text-ink">
                  {r.reason}
                </p>
                {r.detail && (
                  <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed text-ink-2">
                    {r.detail}
                  </p>
                )}
                <p className="mt-3 border-l-2 border-line pl-3 text-[13px] italic text-ink-3">
                  {r.targetSnapshot ?? t("admin.targetDeleted")}
                </p>
                <div className="mt-4 flex gap-3">
                  <button
                    disabled={resolveMutation.isPending}
                    onClick={() =>
                      resolveMutation.mutate({
                        reportId: r.id,
                        action: "resolved",
                        deleteContent: true,
                      })
                    }
                    className="bg-seal px-4 py-1.5 text-[12px] font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:bg-seal-deep disabled:opacity-40"
                  >
                    {t("admin.resolveDelete")}
                  </button>
                  <button
                    disabled={resolveMutation.isPending}
                    onClick={() =>
                      resolveMutation.mutate({
                        reportId: r.id,
                        action: "dismissed",
                      })
                    }
                    className="border border-line px-4 py-1.5 text-[12px] font-semibold uppercase tracking-[0.14em] text-ink-2 transition-colors hover:border-ink disabled:opacity-40"
                  >
                    {t("admin.dismiss")}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}

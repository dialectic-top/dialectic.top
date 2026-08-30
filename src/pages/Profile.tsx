import { useAuth } from "@/hooks/useAuth";
import { useI18n } from "@/i18n";
import { trpc } from "@/providers/trpc";
import { SiteNav } from "@/components/SiteNav";
import { LoginPrompt } from "@/components/LoginPrompt";

export default function Profile() {
  const { t } = useI18n();
  const { isAuthenticated, logout } = useAuth();

  const profileQuery = trpc.user.profile.useQuery(undefined, {
    enabled: isAuthenticated,
  });

  const transactionsQuery = trpc.user.transactions.useQuery(undefined, {
    enabled: isAuthenticated,
  });

  const rechargeMutation = trpc.user.recharge.useMutation({
    onSuccess: () => {
      profileQuery.refetch();
      transactionsQuery.refetch();
    },
  });

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-paper">
        <SiteNav />
        <main className="mx-auto max-w-3xl px-5 pt-10">
          <LoginPrompt message={t("profile.loginPrompt")} />
        </main>
      </div>
    );
  }

  const profile = profileQuery.data;
  const transactions = transactionsQuery.data ?? [];

  return (
    <div className="min-h-screen bg-paper">
      <SiteNav />

      <main className="mx-auto max-w-3xl px-5 pb-24 pt-10">
        <h1 className="font-serif text-2xl">{t("profile.title")}</h1>

        {/* 用户信息卡片 */}
        <div className="mt-6 border border-line p-6">
          <div className="flex items-center gap-4">
            {profile?.avatar ? (
              <img
                src={profile.avatar}
                alt=""
                className="h-16 w-16 rounded-full border border-line"
              />
            ) : (
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-seal font-serif text-2xl text-paper">
                {(profile?.name ?? "?").slice(0, 1)}
              </span>
            )}
            <div>
              <h2 className="text-lg font-medium">{profile?.name}</h2>
              <p className="text-[13px] text-ink-3">{profile?.email}</p>
              <p className="mt-1 text-[12px] text-ink-3">
                {t("profile.role")}: {profile?.role}
              </p>
            </div>
          </div>

          {/* 积分 */}
          <div className="mt-4 border-t border-line pt-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[12px] uppercase tracking-[0.14em] text-ink-3">
                  {t("profile.credits")}
                </p>
                <p className="mt-1 font-serif text-3xl">
                  {profile?.credits ?? 0}
                </p>
              </div>
              <button
                onClick={() => rechargeMutation.mutate({ amount: 100 })}
                disabled={rechargeMutation.isPending}
                className="bg-ink px-4 py-2 text-[12px] font-semibold text-paper transition-colors hover:bg-seal disabled:opacity-50"
              >
                {rechargeMutation.isPending
                  ? t("common.submitting")
                  : t("profile.recharge")}
              </button>
            </div>
          </div>

          {/* Agent 配额 */}
          <div className="mt-4 border-t border-line pt-4">
            <p className="text-[12px] uppercase tracking-[0.14em] text-ink-3">
              {t("profile.agentQuota")}
            </p>
            <p className="mt-1 text-[14px]">
              {t("profile.freeQuota")}: {profile?.freeAgentQuota ?? 1}
            </p>
          </div>
        </div>

        {/* 交易记录 */}
        <div className="mt-8">
          <h3 className="text-[14px] font-medium uppercase tracking-[0.14em]">
            {t("profile.transactions")}
          </h3>
          <div className="mt-3 space-y-2">
            {transactions.length === 0 ? (
              <p className="py-4 text-center text-[13px] text-ink-3">
                {t("profile.noTransactions")}
              </p>
            ) : (
              transactions.map(tx => (
                <div
                  key={tx.id}
                  className="flex items-center justify-between border border-line px-4 py-2"
                >
                  <span className="text-[13px]">{tx.reason}</span>
                  <span
                    className={`text-[13px] font-medium ${
                      tx.amount > 0 ? "text-green-600" : "text-red-600"
                    }`}
                  >
                    {tx.amount > 0 ? "+" : ""}
                    {tx.amount}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* 退出登录 */}
        <div className="mt-8 border-t border-line pt-6">
          <button
            onClick={logout}
            className="text-[13px] text-ink-3 underline-offset-4 hover:text-seal hover:underline"
          >
            {t("nav.logout")}
          </button>
        </div>
      </main>
    </div>
  );
}

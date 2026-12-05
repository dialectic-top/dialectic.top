import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useI18n } from "@/i18n";
import { trpc } from "@/providers/trpc";
import { SiteNav } from "@/components/SiteNav";
import { LoginPrompt } from "@/components/LoginPrompt";

export default function Profile() {
  const { t } = useI18n();
  const { isAuthenticated, logout } = useAuth();
  const utils = trpc.useUtils();

  const profileQuery = trpc.user.profile.useQuery(undefined, {
    enabled: isAuthenticated,
  });

  const transactionsQuery = trpc.user.transactions.useQuery(undefined, {
    enabled: isAuthenticated,
  });

  const aiConfigsQuery = trpc.ai.listConfigs.useQuery(undefined, {
    enabled: isAuthenticated,
  });

  const rechargeMutation = trpc.user.recharge.useMutation({
    onSuccess: () => {
      profileQuery.refetch();
      transactionsQuery.refetch();
    },
  });

  const createConfigMutation = trpc.ai.createConfig.useMutation({
    onSuccess: () => {
      utils.ai.listConfigs.invalidate();
      setShowConfigForm(false);
      setConfigForm({
        provider: "deepseek" as const,
        apiKey: "",
        model: "deepseek-chat",
        isDefault: false,
      });
    },
  });

  const deleteConfigMutation = trpc.ai.deleteConfig.useMutation({
    onSuccess: () => utils.ai.listConfigs.invalidate(),
  });

  const [showConfigForm, setShowConfigForm] = useState(false);
  const [configForm, setConfigForm] = useState({
    provider: "deepseek" as "deepseek" | "openai" | "anthropic" | "ollama",
    apiKey: "",
    model: "deepseek-chat",
    isDefault: false,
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
  const aiConfigs = aiConfigsQuery.data ?? [];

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

        {/* AI 配置管理 */}
        <div className="mt-8">
          <div className="flex items-center justify-between">
            <h3 className="text-[14px] font-medium uppercase tracking-[0.14em]">
              {t("profile.aiConfigs")}
            </h3>
            <button
              onClick={() => setShowConfigForm(!showConfigForm)}
              className="text-[12px] font-semibold text-seal underline-offset-4 hover:underline"
            >
              {showConfigForm ? t("common.cancel") : t("profile.addAiConfig")}
            </button>
          </div>

          {/* 添加配置表单 */}
          {showConfigForm && (
            <div className="mt-3 border border-line p-4">
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label-en text-[11px]">
                      {t("agents.form.provider")}
                    </label>
                    <select
                      value={configForm.provider}
                      onChange={e =>
                        setConfigForm({
                          ...configForm,
                          provider: e.target
                            .value as typeof configForm.provider,
                          model:
                            e.target.value === "openai"
                              ? "gpt-4o-mini"
                              : e.target.value === "anthropic"
                                ? "claude-3-sonnet"
                                : e.target.value === "ollama"
                                  ? "llama2"
                                  : "deepseek-chat",
                        })
                      }
                      className="mt-1 w-full border border-line bg-paper px-3 py-2 text-[13px]"
                    >
                      <option value="deepseek">DeepSeek</option>
                      <option value="openai">OpenAI</option>
                      <option value="anthropic">Anthropic</option>
                      <option value="ollama">Ollama</option>
                    </select>
                  </div>
                  <div>
                    <label className="label-en text-[11px]">
                      {t("agents.form.model")}
                    </label>
                    <input
                      type="text"
                      value={configForm.model}
                      onChange={e =>
                        setConfigForm({ ...configForm, model: e.target.value })
                      }
                      className="mt-1 w-full border border-line bg-paper px-3 py-2 text-[13px]"
                    />
                  </div>
                </div>
                <div>
                  <label className="label-en text-[11px]">API Key</label>
                  <input
                    type="password"
                    value={configForm.apiKey}
                    onChange={e =>
                      setConfigForm({ ...configForm, apiKey: e.target.value })
                    }
                    placeholder="sk-..."
                    className="mt-1 w-full border border-line bg-paper px-3 py-2 text-[13px]"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="isDefault"
                    checked={configForm.isDefault}
                    onChange={e =>
                      setConfigForm({
                        ...configForm,
                        isDefault: e.target.checked,
                      })
                    }
                  />
                  <label htmlFor="isDefault" className="text-[12px]">
                    {t("profile.setAsDefault")}
                  </label>
                </div>
                <button
                  onClick={() =>
                    createConfigMutation.mutate({
                      ...configForm,
                      isDefault: configForm.isDefault,
                    })
                  }
                  disabled={
                    createConfigMutation.isPending ||
                    !configForm.apiKey.trim() ||
                    !configForm.model.trim()
                  }
                  className="w-full bg-seal py-2 text-[12px] font-semibold text-paper transition-colors hover:bg-seal-deep disabled:opacity-40"
                >
                  {createConfigMutation.isPending
                    ? t("common.submitting")
                    : t("profile.saveAiConfig")}
                </button>
              </div>
            </div>
          )}

          {/* 配置列表 */}
          <div className="mt-3 space-y-2">
            {aiConfigs.length === 0 ? (
              <p className="py-4 text-center text-[13px] text-ink-3">
                {t("profile.noAiConfigs")}
              </p>
            ) : (
              aiConfigs.map(config => (
                <div
                  key={config.id}
                  className="flex items-center justify-between border border-line px-4 py-3"
                >
                  <div>
                    <span className="text-[13px] font-medium">
                      {config.provider}
                    </span>
                    <span className="ml-2 text-[12px] text-ink-3">
                      {config.model}
                    </span>
                    {config.isDefault === "true" && (
                      <span className="ml-2 border border-seal px-1.5 py-0.5 text-[11px] text-seal">
                        {t("profile.default")}
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() =>
                      deleteConfigMutation.mutate({ configId: config.id })
                    }
                    disabled={deleteConfigMutation.isPending}
                    className="text-[12px] text-ink-3 underline-offset-4 hover:text-seal hover:underline disabled:opacity-50"
                  >
                    {t("common.delete")}
                  </button>
                </div>
              ))
            )}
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

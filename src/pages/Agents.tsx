import { useState } from "react";
import { Link } from "react-router";
import { SiteNav } from "@/components/SiteNav";
import { useAuth } from "@/hooks/useAuth";
import { useI18n } from "@/i18n";
import { trpc } from "@/providers/trpc";
import { AGENT_TEMPLATES, getTemplateById } from "@/lib/agent-templates";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export default function Agents() {
  const { t } = useI18n();
  const { isAuthenticated } = useAuth();
  const utils = trpc.useUtils();

  const agentsQuery = trpc.agent.list.useQuery(undefined, {
    enabled: isAuthenticated,
  });

  const aiConfigsQuery = trpc.ai.listConfigs.useQuery(undefined, {
    enabled: isAuthenticated,
  });

  const createMutation = trpc.agent.create.useMutation({
    onSuccess: () => {
      utils.agent.list.invalidate();
      setOpen(false);
      setForm({
        aiConfigId: undefined,
        name: "",
        persona: "",
        modelProvider: "deepseek" as const,
        model: "",
        temperature: 0.7,
        systemPrompt: "",
        isUndercover: false,
      });
    },
  });

  const deleteMutation = trpc.agent.delete.useMutation({
    onSuccess: () => utils.agent.list.invalidate(),
  });

  const [open, setOpen] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState("");
  const [form, setForm] = useState({
    aiConfigId: undefined as number | undefined,
    name: "",
    persona: "",
    modelProvider: "deepseek" as string,
    model: "",
    temperature: 0.7,
    systemPrompt: "",
    isUndercover: false,
  });

  // 当选择 AI 配置时，自动填充 provider 和 model
  const handleAiConfigChange = (configId: string) => {
    const id = configId ? Number(configId) : undefined;
    const config = aiConfigsQuery.data?.find(
      (c: { id: number }) => c.id === id
    );
    if (config) {
      setForm({
        ...form,
        aiConfigId: id,
        modelProvider: config.provider,
        model: config.model,
      });
    } else {
      setForm({ ...form, aiConfigId: id });
    }
  };

  const applyTemplate = (templateId: string) => {
    const template = getTemplateById(templateId);
    if (!template) return;
    setSelectedTemplate(templateId);
    setForm({
      ...form,
      name: template.name,
      persona: template.persona,
      systemPrompt: template.systemPrompt,
      model: template.defaultModel,
      temperature: template.defaultTemperature,
    });
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-paper">
        <SiteNav />
        <main className="mx-auto max-w-6xl px-5 pt-20 text-center">
          <p className="font-serif text-xl text-ink-2">{t("agents.login")}</p>
          <Link
            to="/login"
            className="mt-4 inline-block bg-ink px-5 py-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-paper"
          >
            {t("nav.login")}
          </Link>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper">
      <SiteNav />
      <main className="mx-auto max-w-6xl px-5 pb-24 pt-10">
        <div className="flex items-center justify-between">
          <h1 className="font-serif text-3xl font-semibold">
            {t("agents.title")}
          </h1>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <button className="bg-ink px-4 py-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:bg-seal">
                + {t("agents.create")}
              </button>
            </DialogTrigger>
            <DialogContent className="max-w-lg rounded-none border-line bg-paper">
              <DialogHeader>
                <DialogTitle className="font-serif text-xl">
                  {t("agents.create")}
                </DialogTitle>
              </DialogHeader>
              <div className="mt-4 space-y-4">
                {/* 模板选择 */}
                <div>
                  <label className="label-en">
                    {t("agents.form.template")}
                  </label>
                  <select
                    value={selectedTemplate}
                    onChange={e => applyTemplate(e.target.value)}
                    className="mt-1 w-full border border-line bg-paper px-3 py-2 text-[13px]"
                  >
                    <option value="">
                      {t("agents.form.templatePlaceholder")}
                    </option>
                    {AGENT_TEMPLATES.map(tpl => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name}
                      </option>
                    ))}
                  </select>
                  {selectedTemplate && (
                    <p className="mt-1 text-[12px] text-ink-3">
                      {getTemplateById(selectedTemplate)?.persona}
                    </p>
                  )}
                </div>

                {/* AI 配置选择 */}
                <div>
                  <label className="label-en">
                    {t("agents.form.aiConfig")}
                  </label>
                  <select
                    value={form.aiConfigId ?? ""}
                    onChange={e => handleAiConfigChange(e.target.value)}
                    className="mt-1 w-full border border-line bg-paper px-3 py-2 text-[13px]"
                  >
                    <option value="">
                      {t("agents.form.aiConfigPlaceholder")}
                    </option>
                    {aiConfigsQuery.data?.map(
                      (config: {
                        id: number;
                        provider: string;
                        model: string;
                        isDefault: string;
                      }) => (
                        <option key={config.id} value={config.id}>
                          {config.provider} - {config.model}
                          {config.isDefault === "true" ? " (默认)" : ""}
                        </option>
                      )
                    )}
                  </select>
                  {aiConfigsQuery.data?.length === 0 && (
                    <div className="mt-2 border border-dashed border-seal px-3 py-2">
                      <p className="text-[12px] text-seal">
                        {t("agents.form.noAiConfig")}
                      </p>
                      <Link
                        to="/profile"
                        className="mt-1 inline-block text-[12px] font-medium text-seal underline-offset-4 hover:underline"
                      >
                        {t("agents.form.goToConfig")} →
                      </Link>
                    </div>
                  )}
                </div>

                <div>
                  <label className="label-en">{t("agents.form.name")}</label>
                  <Input
                    value={form.name}
                    onChange={e => setForm({ ...form, name: e.target.value })}
                    className="mt-1 rounded-none border-line"
                  />
                </div>
                <div>
                  <label className="label-en">{t("agents.form.persona")}</label>
                  <Textarea
                    value={form.persona}
                    onChange={e =>
                      setForm({ ...form, persona: e.target.value })
                    }
                    className="mt-1 rounded-none border-line"
                    rows={3}
                  />
                </div>

                {/* 供应商和模型（只读展示） */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="label-en">
                      {t("agents.form.provider")}
                    </label>
                    <input
                      type="text"
                      value={form.modelProvider}
                      readOnly
                      className="mt-1 w-full border border-line bg-paper-deep/50 px-3 py-2 text-[13px] text-ink-3"
                    />
                  </div>
                  <div>
                    <label className="label-en">{t("agents.form.model")}</label>
                    <input
                      type="text"
                      value={form.model}
                      readOnly
                      className="mt-1 w-full border border-line bg-paper-deep/50 px-3 py-2 text-[13px] text-ink-3"
                    />
                  </div>
                </div>
                <div>
                  <label className="label-en">
                    {t("agents.form.temperature")}: {form.temperature}
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={2}
                    step={0.1}
                    value={form.temperature}
                    onChange={e =>
                      setForm({
                        ...form,
                        temperature: parseFloat(e.target.value),
                      })
                    }
                    className="mt-1 w-full"
                  />
                </div>
                <div>
                  <label className="label-en">
                    {t("agents.form.systemPrompt")}
                  </label>
                  <Textarea
                    value={form.systemPrompt}
                    onChange={e =>
                      setForm({ ...form, systemPrompt: e.target.value })
                    }
                    className="mt-1 rounded-none border-line"
                    rows={3}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="undercover"
                    checked={form.isUndercover}
                    onChange={e =>
                      setForm({ ...form, isUndercover: e.target.checked })
                    }
                  />
                  <label htmlFor="undercover" className="text-[13px]">
                    {t("agents.form.undercover")}
                  </label>
                </div>
                <button
                  onClick={() => {
                    if (!form.aiConfigId) {
                      alert(t("agents.form.selectAiConfig"));
                      return;
                    }
                    createMutation.mutate({
                      aiConfigId: form.aiConfigId,
                      name: form.name,
                      persona: form.persona,
                      modelProvider: form.modelProvider as
                        "deepseek" | "openai" | "anthropic" | "ollama",
                      model: form.model,
                      temperature: form.temperature,
                      systemPrompt: form.systemPrompt,
                      isUndercover: form.isUndercover,
                    });
                  }}
                  disabled={
                    createMutation.isPending ||
                    !form.name.trim() ||
                    !form.model.trim() ||
                    !form.aiConfigId
                  }
                  className="w-full bg-seal py-2.5 text-[13px] font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:bg-seal-deep disabled:opacity-40"
                >
                  {createMutation.isPending
                    ? t("common.submitting")
                    : t("agents.create")}
                </button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        {agentsQuery.isLoading && (
          <p className="py-16 text-center text-[13px] text-ink-3">
            {t("common.loading")}
          </p>
        )}

        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {agentsQuery.data?.map(agent => (
            <div key={agent.id} className="border border-line bg-paper p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-serif text-lg font-semibold">
                  {agent.name}
                </h3>
                <button
                  onClick={() => deleteMutation.mutate({ id: agent.id })}
                  className="text-[12px] text-ink-3 hover:text-seal"
                >
                  {t("common.delete")}
                </button>
              </div>
              {agent.persona && (
                <p className="mt-2 text-[13px] text-ink-2">{agent.persona}</p>
              )}
              <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-ink-3">
                <span className="border border-line px-2 py-0.5">
                  {agent.modelProvider}
                </span>
                <span className="border border-line px-2 py-0.5">
                  {agent.model}
                </span>
                <span className="border border-line px-2 py-0.5">
                  T={agent.temperature}
                </span>
                {agent.isUndercover === "true" && (
                  <span className="border border-seal px-2 py-0.5 text-seal">
                    {t("agents.undercover")}
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>

        {agentsQuery.data?.length === 0 && (
          <div className="mt-16 border border-dashed border-line py-16 text-center">
            <p className="font-serif text-lg text-ink-2">{t("agents.empty")}</p>
          </div>
        )}
      </main>
    </div>
  );
}

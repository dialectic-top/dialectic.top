import { useI18n } from "@/i18n";

/**
 * AI 生成内容的统一显式标识（《生成式人工智能服务管理暂行办法》合规）。
 * 所有展示 AI 内容的位置必须使用本组件，不得内联 🤖 凑数。
 */
export function AiBadge({ className = "" }: { className?: string }) {
  const { t } = useI18n();
  return (
    <span
      title={t("ai.badge.title")}
      className={`inline-flex items-center gap-1 border border-seal/60 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-[0.1em] text-seal ${className}`}
    >
      <span aria-hidden>🤖</span>
      {t("ai.badge")}
    </span>
  );
}

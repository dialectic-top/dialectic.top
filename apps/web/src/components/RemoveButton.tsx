import { useState } from "react";
import { useI18n } from "@/i18n";
import { trpc } from "@/providers/trpc";

type RemoveButtonProps = {
  targetType: "topic" | "argument";
  targetId: number;
  /** 深色区块（synthesis）内使用浅色描边 */
  dark?: boolean;
  onRemoved?: () => void;
};

/**
 * 直删入口（content.remove 能力，moderator+；渲染与否由父组件按能力判定）。
 * 两段式确认防误触：第一次点击进入确认态，再点执行。
 */
export function RemoveButton({
  targetType,
  targetId,
  dark,
  onRemoved,
}: RemoveButtonProps) {
  const { t } = useI18n();
  const [confirming, setConfirming] = useState(false);

  const mutation = trpc.admin.removeContent.useMutation({
    onSuccess: () => onRemoved?.(),
  });

  const base =
    "text-[11px] font-medium uppercase tracking-[0.14em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-seal disabled:opacity-40";
  const tone = confirming
    ? "text-seal"
    : dark
      ? "text-paper/40 hover:text-paper/80"
      : "text-ink-3 hover:text-seal";

  return (
    <button
      type="button"
      disabled={mutation.isPending}
      onClick={() => {
        if (!confirming) {
          setConfirming(true);
          return;
        }
        mutation.mutate({ targetType, targetId });
      }}
      onBlur={() => setConfirming(false)}
      className={`${base} ${tone}`}
    >
      {confirming ? t("content.remove.confirm") : t("content.remove")}
    </button>
  );
}

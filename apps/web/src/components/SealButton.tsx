import { useI18n } from "@/i18n";

type Props = {
  count: number;
  pressed: boolean;
  disabled?: boolean;
  onPress: () => void;
};

/** The vermillion seal of assent — pressed onto an argument that convinced you. */
export function SealButton({ count, pressed, disabled, onPress }: Props) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      className="seal-btn"
      data-pressed={pressed}
      disabled={disabled}
      onClick={onPress}
      aria-pressed={pressed}
    >
      <span>{pressed ? t("endorsed") : t("endorse")}</span>
      <span className="font-sans text-[12px] tabular-nums">{count}</span>
    </button>
  );
}

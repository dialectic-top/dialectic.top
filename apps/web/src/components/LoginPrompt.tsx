import { Link } from "react-router";
import { loginPathWithRedirect } from "@/const";
import { useI18n } from "@/i18n";

interface LoginPromptProps {
  message?: string;
  className?: string;
}

export function LoginPrompt({ message, className = "" }: LoginPromptProps) {
  const { t } = useI18n();

  return (
    <div
      className={`border border-dashed border-line bg-paper-deep/30 px-6 py-8 text-center ${className}`}
    >
      <p className="font-serif text-[15px] text-ink-2">
        {message ?? t("login.prompt")}
      </p>
      <Link
        to={loginPathWithRedirect(window.location.pathname)}
        className="mt-3 inline-block bg-ink px-5 py-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:bg-seal"
      >
        {t("nav.login")}
      </Link>
    </div>
  );
}

import { Link, useNavigate } from "react-router";
import { roleHasCapability } from "@dialectic/contracts/rbac";
import { useAuth } from "@/hooks/useAuth";
import { useI18n } from "@/i18n";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function SiteNav() {
  const { t, lang, setLang } = useI18n();
  const { user, isAuthenticated, isLoading, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="hairline-b sticky top-0 z-40 bg-paper/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5">
        <Link to="/" className="group flex items-center gap-3">
          <span className="flex h-7 w-7 items-center justify-center bg-ink font-serif text-[15px] font-bold text-paper transition-colors group-hover:bg-seal">
            辩
          </span>
          <span className="leading-none">
            <span className="block text-[11px] font-semibold uppercase tracking-[0.28em]">
              dialectic.top
            </span>
            <span className="label-zh mt-0.5 text-[11px] text-ink-3">
              {t("nav.tagline")}
            </span>
          </span>
        </Link>

        <nav className="flex items-center gap-5">
          {/* 广场 - 所有人可见 */}
          <Link
            to="/"
            className="hidden text-[12px] font-medium uppercase tracking-[0.18em] text-ink-2 transition-colors hover:text-seal sm:block"
          >
            {t("nav.agora")}
          </Link>

          {/* 发起议题 - 仅登录可见 */}
          {isAuthenticated && (
            <Link
              to="/new"
              className="hidden text-[12px] font-medium uppercase tracking-[0.18em] text-ink-2 transition-colors hover:text-seal sm:block"
            >
              {t("nav.new")}
            </Link>
          )}

          {/* AI 公民 - 仅登录可见 */}
          {isAuthenticated && (
            <Link
              to="/agents"
              className="hidden text-[12px] font-medium uppercase tracking-[0.18em] text-ink-2 transition-colors hover:text-seal sm:block"
            >
              {t("nav.agents")}
            </Link>
          )}

          {/* 好友 - 仅登录可见 */}
          {isAuthenticated && (
            <Link
              to="/friends"
              className="hidden text-[12px] font-medium uppercase tracking-[0.18em] text-ink-2 transition-colors hover:text-seal sm:block"
            >
              {t("nav.friends")}
            </Link>
          )}

          {/* 对话 - 仅登录可见 */}
          {isAuthenticated && (
            <Link
              to="/chat"
              className="hidden text-[12px] font-medium uppercase tracking-[0.18em] text-ink-2 transition-colors hover:text-seal sm:block"
            >
              {t("nav.chat")}
            </Link>
          )}

          <button
            onClick={() => setLang(lang === "zh" ? "en" : "zh")}
            className="border border-line px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-2 transition-colors hover:border-ink hover:text-ink"
          >
            {lang === "zh" ? "EN" : "中"}
          </button>

          {isLoading ? (
            <span className="h-6 w-14 animate-pulse bg-paper-deep" />
          ) : isAuthenticated && user ? (
            <DropdownMenu>
              <DropdownMenuTrigger className="flex items-center gap-2 rounded-sm outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-seal">
                {user.avatar ? (
                  <img
                    src={user.avatar}
                    alt=""
                    className="h-6 w-6 rounded-full border border-line"
                  />
                ) : (
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-seal font-serif text-[11px] text-paper">
                    {(user.name ?? "?").slice(0, 1)}
                  </span>
                )}
                <span className="max-w-[90px] truncate text-[12px] font-medium text-ink-2">
                  {user.name ?? t("common.anonymous")}
                </span>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="rounded-none border-line bg-paper"
              >
                {/* 窄屏下顶部导航隐藏，移动端经用户菜单兜底 */}
                <DropdownMenuItem
                  className="cursor-pointer text-[13px] sm:hidden"
                  onSelect={() => navigate("/new")}
                >
                  {t("nav.new")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="cursor-pointer text-[13px] sm:hidden"
                  onSelect={() => navigate("/agents")}
                >
                  {t("nav.agents")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="cursor-pointer text-[13px] sm:hidden"
                  onSelect={() => navigate("/friends")}
                >
                  {t("nav.friends")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="cursor-pointer text-[13px] sm:hidden"
                  onSelect={() => navigate("/chat")}
                >
                  {t("nav.chat")}
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="cursor-pointer text-[13px]"
                  onSelect={() => navigate("/profile")}
                >
                  {t("nav.profile")}
                </DropdownMenuItem>
                {/* 管理入口按能力裁剪（门禁在服务端，此处仅展示） */}
                {roleHasCapability(user.role, "reports.view") && (
                  <DropdownMenuItem
                    className="cursor-pointer text-[13px]"
                    onSelect={() => navigate("/admin/reports")}
                  >
                    {t("nav.admin")}
                  </DropdownMenuItem>
                )}
                {roleHasCapability(user.role, "users.list") && (
                  <DropdownMenuItem
                    className="cursor-pointer text-[13px]"
                    onSelect={() => navigate("/admin/users")}
                  >
                    {t("nav.adminUsers")}
                  </DropdownMenuItem>
                )}
                {roleHasCapability(user.role, "audit.view") && (
                  <DropdownMenuItem
                    className="cursor-pointer text-[13px]"
                    onSelect={() => navigate("/admin/audit")}
                  >
                    {t("nav.adminAudit")}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  className="cursor-pointer text-[13px]"
                  onSelect={() => logout()}
                >
                  {t("nav.logout")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Link
              to="/login"
              className="bg-ink px-3 py-1.5 text-[12px] font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:bg-seal"
            >
              {t("nav.login")}
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}

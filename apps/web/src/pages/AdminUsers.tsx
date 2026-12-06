import { useState } from "react";
import { SiteNav } from "@/components/SiteNav";
import { useAuth } from "@/hooks/useAuth";
import { useI18n } from "@/i18n";
import { trpc } from "@/providers/trpc";
import { UserRoles, roleHasCapability } from "@dialectic/contracts/rbac";
import type { UserRole } from "@dialectic/contracts/rbac";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type UserItem = {
  id: number;
  unionId: string;
  name: string | null;
  role: UserRole;
  freeAgentQuota: number | null;
  credits: number | null;
  isMuted: boolean;
  isBanned: boolean;
  isOwner: boolean;
  lastSignInAt: Date | null;
};

/** 角色下拉（按 docs/rbac-design.md §二的约束禁用不可选项） */
function RoleSelect({
  item,
  meId,
  meIsOwner,
  onChange,
  pending,
}: {
  item: UserItem;
  meId: number;
  meIsOwner: boolean;
  onChange: (role: UserRole) => void;
  pending: boolean;
}) {
  const { t } = useI18n();
  // 不可改：自己、owner 本人；撤销 admin 仅限 owner 操作
  const disabled =
    pending ||
    item.id === meId ||
    item.isOwner ||
    (item.role === "admin" && !meIsOwner);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={disabled}
        className="border border-line px-2 py-1 text-[12px] font-medium text-ink-2 transition-colors hover:border-ink disabled:opacity-40"
      >
        {t(`admin.role.${item.role}` as const)}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="rounded-none border-line bg-paper"
      >
        {UserRoles.map(role => (
          <DropdownMenuItem
            key={role}
            // 授予 admin 仅限 owner
            disabled={role === "admin" && !meIsOwner}
            className="cursor-pointer text-[13px]"
            onSelect={() => {
              if (role !== item.role) onChange(role);
            }}
          >
            {t(`admin.role.${role}` as const)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** 配额编辑：本地草稿 + 保存 */
function QuotaEditor({
  item,
  onSave,
  pending,
}: {
  item: UserItem;
  onSave: (quota: number) => void;
  pending: boolean;
}) {
  const { t } = useI18n();
  const [draft, setDraft] = useState(String(item.freeAgentQuota ?? 0));
  const parsed = Number.parseInt(draft, 10);
  const valid = Number.isInteger(parsed) && parsed >= 0 && parsed <= 100;
  const dirty = valid && parsed !== item.freeAgentQuota;

  return (
    <span className="flex items-center gap-1">
      <input
        type="number"
        min={0}
        max={100}
        value={draft}
        onChange={e => setDraft(e.target.value)}
        aria-label={t("admin.users.quota")}
        className="w-14 border border-line bg-paper px-1.5 py-1 text-[12px] text-ink outline-none focus:border-ink"
      />
      <button
        disabled={!dirty || pending}
        onClick={() => onSave(parsed)}
        className="border border-line px-2 py-1 text-[12px] font-semibold text-ink-2 transition-colors hover:border-ink disabled:opacity-40"
      >
        {t("admin.users.save")}
      </button>
    </span>
  );
}

export default function AdminUsers() {
  const { t, lang } = useI18n();
  const { user, isAuthenticated, isLoading } = useAuth();
  const utils = trpc.useUtils();

  const canList =
    isAuthenticated && !!user && roleHasCapability(user.role, "users.list");

  const [search, setSearch] = useState("");
  const [query, setQuery] = useState<string | undefined>(undefined);

  const usersQuery = trpc.admin.listUsers.useInfiniteQuery(
    { limit: 20, query },
    {
      enabled: canList,
      retry: false,
      getNextPageParam: lastPage => lastPage.nextCursor ?? undefined,
    }
  );

  const roleMutation = trpc.admin.setUserRole.useMutation({
    onSuccess: () => utils.admin.listUsers.invalidate(),
  });
  const quotaMutation = trpc.admin.setUserQuota.useMutation({
    onSuccess: () => utils.admin.listUsers.invalidate(),
  });
  const muteMutation = trpc.admin.setUserMuted.useMutation({
    onSuccess: () => utils.admin.listUsers.invalidate(),
  });
  const banMutation = trpc.admin.setUserBanned.useMutation({
    onSuccess: () => utils.admin.listUsers.invalidate(),
  });
  const sanctionPending = muteMutation.isPending || banMutation.isPending;
  const sanctionError = muteMutation.error ?? banMutation.error;

  const items = usersQuery.data?.pages.flatMap(p => p.items) ?? [];

  return (
    <div className="min-h-screen bg-paper">
      <SiteNav />
      <main className="mx-auto max-w-6xl px-5 pb-24 pt-10">
        <h1 className="font-serif text-3xl font-semibold">
          {t("admin.users")}
        </h1>

        {isLoading ? null : !canList ? (
          <p className="mt-10 border border-dashed border-line px-5 py-12 text-center text-[13px] text-ink-3">
            {t("admin.forbidden")}
          </p>
        ) : (
          <>
            <form
              className="mt-6 flex gap-2"
              onSubmit={e => {
                e.preventDefault();
                setQuery(search.trim() || undefined);
              }}
            >
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder={t("admin.users.search")}
                className="w-72 border border-line bg-paper px-3 py-1.5 text-[13px] text-ink outline-none focus:border-ink"
              />
            </form>

            {usersQuery.isLoading ? (
              <p className="py-24 text-center text-[13px] text-ink-3">
                {t("common.loading")}
              </p>
            ) : items.length === 0 ? (
              <p className="mt-10 border border-dashed border-line px-5 py-12 text-center text-[13px] italic text-ink-3">
                {t("admin.users.empty")}
              </p>
            ) : (
              <div className="mt-6 space-y-3">
                {items.map(u => (
                  <article
                    key={u.id}
                    className="flex flex-wrap items-center gap-x-4 gap-y-2 border border-line bg-paper p-4"
                  >
                    <div className="min-w-48">
                      <p className="text-[14px] font-semibold text-ink">
                        {u.name ?? t("common.anonymous")}
                        {u.id === user?.id && (
                          <span className="ml-2 text-[11px] font-normal text-ink-3">
                            {t("admin.users.self")}
                          </span>
                        )}
                        {u.isOwner && (
                          <span className="ml-2 text-[11px] font-normal text-seal">
                            {t("admin.users.owner")}
                          </span>
                        )}
                        {u.isBanned && (
                          <span className="ml-2 bg-seal px-1.5 py-0.5 text-[10px] font-semibold text-paper">
                            {t("admin.users.banned")}
                          </span>
                        )}
                        {!u.isBanned && u.isMuted && (
                          <span className="ml-2 border border-seal px-1.5 py-0.5 text-[10px] font-semibold text-seal">
                            {t("admin.users.muted")}
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-[11px] text-ink-3">
                        {u.unionId}
                        {u.lastSignInAt &&
                          ` · ${t("admin.users.lastSignIn")} ${new Date(
                            u.lastSignInAt
                          ).toLocaleDateString(
                            lang === "zh" ? "zh-CN" : "en-US"
                          )}`}
                      </p>
                    </div>

                    <span className="text-[11px] uppercase tracking-[0.14em] text-ink-3">
                      {t("admin.users.credits")} {u.credits ?? 0}
                    </span>

                    <span className="flex items-center gap-1 text-[11px] uppercase tracking-[0.14em] text-ink-3">
                      {t("admin.users.quota")}
                      <QuotaEditor
                        item={u}
                        pending={quotaMutation.isPending}
                        onSave={quota =>
                          quotaMutation.mutate({
                            targetUserId: u.id,
                            quota,
                          })
                        }
                      />
                    </span>

                    <span className="ml-auto flex items-center gap-2">
                      <span className="text-[11px] uppercase tracking-[0.14em] text-ink-3">
                        {t("admin.users.role")}
                      </span>
                      <RoleSelect
                        item={u}
                        meId={user?.id ?? -1}
                        meIsOwner={!!user?.isOwner}
                        pending={roleMutation.isPending}
                        onChange={role =>
                          roleMutation.mutate({
                            targetUserId: u.id,
                            role,
                          })
                        }
                      />
                      {/* 制裁约束同 RoleSelect：自己/owner 不可，admin 仅 owner 可 */}
                      <button
                        disabled={
                          sanctionPending ||
                          u.id === user?.id ||
                          u.isOwner ||
                          (u.role === "admin" && !user?.isOwner)
                        }
                        onClick={() =>
                          muteMutation.mutate({
                            targetUserId: u.id,
                            muted: !u.isMuted,
                          })
                        }
                        className="border border-line px-2 py-1 text-[12px] font-semibold text-ink-2 transition-colors hover:border-seal hover:text-seal disabled:opacity-40"
                      >
                        {u.isMuted
                          ? t("admin.users.unmute")
                          : t("admin.users.mute")}
                      </button>
                      <button
                        disabled={
                          sanctionPending ||
                          u.id === user?.id ||
                          u.isOwner ||
                          (u.role === "admin" && !user?.isOwner)
                        }
                        onClick={() =>
                          banMutation.mutate({
                            targetUserId: u.id,
                            banned: !u.isBanned,
                          })
                        }
                        className={`border px-2 py-1 text-[12px] font-semibold transition-colors disabled:opacity-40 ${
                          u.isBanned
                            ? "border-line text-ink-2 hover:border-ink"
                            : "border-seal text-seal hover:bg-seal hover:text-paper"
                        }`}
                      >
                        {u.isBanned
                          ? t("admin.users.unban")
                          : t("admin.users.ban")}
                      </button>
                    </span>
                  </article>
                ))}
              </div>
            )}

            {(roleMutation.error || quotaMutation.error || sanctionError) && (
              <p className="mt-4 text-[13px] text-seal">
                {
                  (roleMutation.error ?? quotaMutation.error ?? sanctionError)
                    ?.message
                }
              </p>
            )}

            {usersQuery.hasNextPage && (
              <div className="mt-6 text-center">
                <button
                  disabled={usersQuery.isFetchingNextPage}
                  onClick={() => usersQuery.fetchNextPage()}
                  className="border border-line px-4 py-1.5 text-[12px] font-semibold uppercase tracking-[0.14em] text-ink-2 transition-colors hover:border-ink disabled:opacity-40"
                >
                  {t("admin.users.loadMore")}
                </button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}

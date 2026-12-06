import { useState } from "react";
import { Link, useParams } from "react-router";
import { SiteNav } from "@/components/SiteNav";
import { useAuth } from "@/hooks/useAuth";
import { useI18n, type DictKey } from "@/i18n";
import { trpc } from "@/providers/trpc";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export default function SpaceSettings() {
  const { slug = "" } = useParams<{ slug: string }>();
  const { t } = useI18n();
  const { user } = useAuth({ redirectOnUnauthenticated: true });
  const utils = trpc.useUtils();

  const spaceQuery = trpc.space.get.useQuery({ slug }, { retry: false });
  const space = spaceQuery.data;
  const canManage =
    space?.hasAccess === true &&
    (space.viewerRole === "owner" || user?.role === "admin");

  const membersQuery = trpc.space.members.useQuery(
    { slug },
    { enabled: canManage, retry: false }
  );

  // 表单草稿：space 到达后初始化一次
  const [name, setName] = useState<string | null>(null);
  const [description, setDescription] = useState<string | null>(null);
  const [prevSpace, setPrevSpace] = useState(space);
  if (space !== prevSpace) {
    setPrevSpace(space);
    if (space?.hasAccess) {
      setName(space.name);
      setDescription(space.description ?? "");
    }
  }
  const [newPassword, setNewPassword] = useState("");

  const invalidate = () => {
    utils.space.get.invalidate({ slug });
    utils.space.members.invalidate({ slug });
  };
  const updateMutation = trpc.space.update.useMutation({
    onSuccess: invalidate,
  });
  const roleMutation = trpc.space.setMemberRole.useMutation({
    onSuccess: invalidate,
  });
  const kickMutation = trpc.space.removeMember.useMutation({
    onSuccess: invalidate,
  });

  return (
    <div className="min-h-screen bg-paper">
      <SiteNav />
      <main className="mx-auto max-w-3xl px-5 pb-24 pt-10">
        <Link
          to={`/s/${slug}`}
          className="text-[12px] font-medium uppercase tracking-[0.2em] text-ink-3 transition-colors hover:text-seal"
        >
          ← /s/{slug}
        </Link>

        {spaceQuery.isLoading ? (
          <p className="py-24 text-center text-[13px] text-ink-3">
            {t("common.loading")}
          </p>
        ) : !canManage ? (
          <p className="mt-10 border border-dashed border-line px-5 py-12 text-center text-[13px] text-ink-3">
            {t("admin.forbidden")}
          </p>
        ) : (
          space?.hasAccess && (
            <>
              <h1 className="mt-6 font-serif text-3xl font-semibold">
                {t("space.settings")}
              </h1>

              {/* ── 基本信息 ───────────────────────────────── */}
              <section className="mt-8 border border-line bg-paper p-6">
                <span className="label-en">{t("space.new.name")}</span>
                <Input
                  value={name ?? ""}
                  onChange={e => setName(e.target.value)}
                  maxLength={120}
                  className="mt-2 h-auto rounded-none border-line bg-paper px-4 py-2.5 text-[14px] focus-visible:ring-seal"
                />
                <span className="label-en mt-5 block">
                  {t("space.new.desc")}
                </span>
                <Textarea
                  value={description ?? ""}
                  onChange={e => setDescription(e.target.value)}
                  rows={3}
                  maxLength={2000}
                  className="mt-2 rounded-none border-line bg-paper text-[14px] focus-visible:ring-seal"
                />
                <span className="label-en mt-5 block">
                  {t("space.password.change")}
                </span>
                <Input
                  type="password"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder={t("space.new.password.ph")}
                  maxLength={64}
                  className="mt-2 h-auto rounded-none border-line bg-paper px-4 py-2.5 text-[14px] focus-visible:ring-seal"
                />
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    disabled={
                      updateMutation.isPending ||
                      !name?.trim() ||
                      (newPassword.length > 0 && newPassword.length < 4)
                    }
                    onClick={() =>
                      updateMutation.mutate({
                        slug,
                        name: (name ?? "").trim(),
                        description: (description ?? "").trim() || null,
                        ...(newPassword ? { password: newPassword } : {}),
                      })
                    }
                    className="bg-ink px-5 py-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:bg-seal disabled:opacity-40"
                  >
                    {t("space.save")}
                  </button>
                  {space.visibility === "password" && (
                    <button
                      disabled={updateMutation.isPending}
                      onClick={() =>
                        updateMutation.mutate({ slug, password: null })
                      }
                      className="border border-seal px-4 py-2 text-[12px] font-semibold text-seal transition-colors hover:bg-seal hover:text-paper disabled:opacity-40"
                    >
                      {t("space.password.remove")}
                    </button>
                  )}
                  {updateMutation.isSuccess && (
                    <span className="text-[12px] text-ink-3">
                      {t("space.saved")}
                    </span>
                  )}
                  {updateMutation.error && (
                    <span className="text-[12px] text-seal">
                      {updateMutation.error.message}
                    </span>
                  )}
                </div>
              </section>

              {/* ── 成员 ───────────────────────────────────── */}
              <section className="mt-8 border border-line bg-paper p-6">
                <h2 className="label-en">{t("space.members")}</h2>
                {membersQuery.isLoading ? (
                  <p className="py-8 text-center text-[13px] text-ink-3">
                    {t("common.loading")}
                  </p>
                ) : (
                  <div className="mt-4 space-y-2">
                    {(membersQuery.data ?? []).map(m => (
                      <div
                        key={m.userId}
                        className="flex flex-wrap items-center gap-3 border border-line px-4 py-3"
                      >
                        <span className="text-[13.5px] font-semibold text-ink">
                          {m.name ?? t("common.anonymous")}
                        </span>
                        <span className="text-[11px] uppercase tracking-[0.14em] text-ink-3">
                          {t(`space.role.${m.role}` as DictKey)}
                        </span>
                        {m.role !== "owner" && m.userId !== user?.id && (
                          <span className="ml-auto flex gap-2">
                            <button
                              disabled={roleMutation.isPending}
                              onClick={() =>
                                roleMutation.mutate({
                                  slug,
                                  targetUserId: m.userId,
                                  role:
                                    m.role === "moderator"
                                      ? "member"
                                      : "moderator",
                                })
                              }
                              className="border border-line px-2 py-1 text-[11px] font-semibold text-ink-2 transition-colors hover:border-ink disabled:opacity-40"
                            >
                              {m.role === "moderator"
                                ? t("space.setMember")
                                : t("space.setModerator")}
                            </button>
                            <button
                              disabled={kickMutation.isPending}
                              onClick={() =>
                                kickMutation.mutate({
                                  slug,
                                  targetUserId: m.userId,
                                })
                              }
                              className="border border-seal px-2 py-1 text-[11px] font-semibold text-seal transition-colors hover:bg-seal hover:text-paper disabled:opacity-40"
                            >
                              {t("space.kick")}
                            </button>
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {(roleMutation.error ?? kickMutation.error) && (
                  <p className="mt-3 text-[12px] text-seal">
                    {(roleMutation.error ?? kickMutation.error)?.message}
                  </p>
                )}
              </section>
            </>
          )
        )}
      </main>
    </div>
  );
}

import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { SiteNav } from "@/components/SiteNav";
import { useAuth } from "@/hooks/useAuth";
import { useI18n } from "@/i18n";
import { trpc } from "@/providers/trpc";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export default function SpaceNew() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth({ redirectOnUnauthenticated: true });

  const [slug, setSlug] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [password, setPassword] = useState("");

  const createMutation = trpc.space.create.useMutation({
    onSuccess: space => navigate(`/s/${space.slug}`),
  });

  const canSubmit =
    isAuthenticated &&
    !createMutation.isPending &&
    /^[a-z0-9][a-z0-9-]{1,62}$/.test(slug) &&
    !["agora", "admin", "api", "new", "settings"].includes(slug) &&
    name.trim().length >= 1 &&
    (password.length === 0 || password.length >= 4);

  return (
    <div className="min-h-screen bg-paper">
      <SiteNav />
      <main className="mx-auto max-w-2xl px-5 pb-24 pt-10">
        <Link
          to="/s"
          className="text-[12px] font-medium uppercase tracking-[0.2em] text-ink-3 transition-colors hover:text-seal"
        >
          ← {t("spaces.title")}
        </Link>
        <h1 className="mt-6 font-serif text-3xl font-semibold">
          {t("space.new.title")}
        </h1>

        <div className="mt-8 space-y-6 border border-line bg-paper-deep/30 p-7">
          <div>
            <span className="label-en">{t("space.new.slug")}</span>
            <Input
              value={slug}
              onChange={e => setSlug(e.target.value.toLowerCase())}
              placeholder={t("space.new.slug.ph")}
              maxLength={63}
              className="mt-2 h-auto rounded-none border-line bg-paper px-4 py-2.5 font-mono text-[14px] focus-visible:ring-seal"
            />
          </div>
          <div>
            <span className="label-en">{t("space.new.name")}</span>
            <Input
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder={t("space.new.name.ph")}
              maxLength={120}
              className="mt-2 h-auto rounded-none border-line bg-paper px-4 py-2.5 text-[14px] focus-visible:ring-seal"
            />
          </div>
          <div>
            <span className="label-en">{t("space.new.desc")}</span>
            <Textarea
              value={description}
              onChange={e => setDescription(e.target.value)}
              rows={3}
              maxLength={2000}
              className="mt-2 rounded-none border-line bg-paper text-[14px] focus-visible:ring-seal"
            />
          </div>
          <div>
            <span className="label-en">{t("space.new.password")}</span>
            <Input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder={t("space.new.password.ph")}
              maxLength={64}
              className="mt-2 h-auto rounded-none border-line bg-paper px-4 py-2.5 text-[14px] focus-visible:ring-seal"
            />
          </div>

          <div className="flex items-center justify-between border-t border-line pt-5">
            {createMutation.error ? (
              <span className="text-[13px] text-seal">
                {createMutation.error.message}
              </span>
            ) : (
              <span />
            )}
            <button
              disabled={!canSubmit}
              onClick={() =>
                createMutation.mutate({
                  slug,
                  name: name.trim(),
                  description: description.trim() || undefined,
                  password: password || undefined,
                })
              }
              className="bg-seal px-8 py-2.5 text-[13px] font-semibold uppercase tracking-[0.16em] text-paper transition-colors hover:bg-seal-deep disabled:cursor-not-allowed disabled:opacity-40"
            >
              {t("space.new.submit")}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

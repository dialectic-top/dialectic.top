import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { useI18n } from "@/i18n";
import { trpc } from "@/providers/trpc";
import { SiteNav } from "@/components/SiteNav";
import { LoginPrompt } from "@/components/LoginPrompt";

export default function Friends() {
  const { t } = useI18n();
  const { isAuthenticated } = useAuth();
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<"friends" | "requests">("friends");

  const friendsQuery = trpc.friend.list.useQuery(undefined, {
    enabled: isAuthenticated,
  });

  const requestsQuery = trpc.friend.requests.useQuery(undefined, {
    enabled: isAuthenticated,
  });

  const searchQuery_fn = trpc.friend.search.useQuery(
    { query: searchQuery },
    { enabled: isAuthenticated && searchQuery.length >= 1 }
  );

  const addMutation = trpc.friend.add.useMutation({
    onSuccess: () => {
      setSearchQuery("");
      friendsQuery.refetch();
    },
  });

  const acceptMutation = trpc.friend.accept.useMutation({
    onSuccess: () => {
      requestsQuery.refetch();
      friendsQuery.refetch();
    },
  });

  const rejectMutation = trpc.friend.reject.useMutation({
    onSuccess: () => {
      requestsQuery.refetch();
    },
  });

  const removeMutation = trpc.friend.remove.useMutation({
    onSuccess: () => {
      friendsQuery.refetch();
    },
  });

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-paper">
        <SiteNav />
        <main className="mx-auto max-w-3xl px-5 pt-10">
          <LoginPrompt message={t("friends.loginPrompt")} />
        </main>
      </div>
    );
  }

  const friends = friendsQuery.data ?? [];
  const requests = requestsQuery.data ?? [];
  const searchResults = searchQuery_fn.data ?? [];

  return (
    <div className="min-h-screen bg-paper">
      <SiteNav />

      <main className="mx-auto max-w-3xl px-5 pb-24 pt-10">
        <h1 className="font-serif text-2xl">{t("friends.title")}</h1>

        {/* 搜索添加好友 */}
        <div className="mt-6">
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder={t("friends.searchPlaceholder")}
            className="w-full border border-line bg-paper px-4 py-2.5 text-[14px] outline-none transition-colors placeholder:text-ink-3 focus:border-ink"
          />

          {searchQuery.length >= 1 && (
            <div className="mt-2 border border-line">
              {searchResults.length === 0 ? (
                <p className="px-4 py-3 text-[13px] text-ink-3">
                  {t("friends.noResults")}
                </p>
              ) : (
                searchResults.map(
                  (user: {
                    id: number;
                    name: string | null;
                    avatar: string | null;
                  }) => (
                    <div
                      key={user.id}
                      className="flex items-center justify-between border-b border-line px-4 py-3 last:border-b-0"
                    >
                      <div className="flex items-center gap-3">
                        {user.avatar ? (
                          <img
                            src={user.avatar}
                            alt=""
                            className="h-8 w-8 rounded-full border border-line"
                          />
                        ) : (
                          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-seal font-serif text-[12px] text-paper">
                            {(user.name ?? "?").slice(0, 1)}
                          </span>
                        )}
                        <span className="text-[14px]">{user.name}</span>
                      </div>
                      <button
                        onClick={() =>
                          addMutation.mutate({ addresseeId: user.id })
                        }
                        disabled={addMutation.isPending}
                        className="bg-ink px-3 py-1 text-[12px] font-semibold text-paper transition-colors hover:bg-seal disabled:opacity-50"
                      >
                        {t("friends.add")}
                      </button>
                    </div>
                  )
                )
              )}
            </div>
          )}
        </div>

        {/* 标签切换 */}
        <div className="mt-8 flex border-b border-line">
          <button
            onClick={() => setActiveTab("friends")}
            className={`px-4 py-2 text-[13px] font-medium transition-colors ${
              activeTab === "friends"
                ? "border-b-2 border-ink text-ink"
                : "text-ink-3 hover:text-ink"
            }`}
          >
            {t("friends.tabFriends")} ({friends.length})
          </button>
          <button
            onClick={() => setActiveTab("requests")}
            className={`px-4 py-2 text-[13px] font-medium transition-colors ${
              activeTab === "requests"
                ? "border-b-2 border-ink text-ink"
                : "text-ink-3 hover:text-ink"
            }`}
          >
            {t("friends.tabRequests")} ({requests.length})
          </button>
        </div>

        {/* 好友列表 */}
        {activeTab === "friends" && (
          <div className="mt-4 space-y-2">
            {friends.length === 0 ? (
              <p className="py-8 text-center text-[13px] text-ink-3">
                {t("friends.empty")}
              </p>
            ) : (
              friends.map(
                (row: {
                  friendship: { id: number };
                  friend: {
                    id: number;
                    name: string | null;
                    avatar: string | null;
                  };
                }) => (
                  <div
                    key={row.friendship.id}
                    className="flex items-center justify-between border border-line px-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      {row.friend.avatar ? (
                        <img
                          src={row.friend.avatar}
                          alt=""
                          className="h-8 w-8 rounded-full border border-line"
                        />
                      ) : (
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-seal font-serif text-[12px] text-paper">
                          {(row.friend.name ?? "?").slice(0, 1)}
                        </span>
                      )}
                      <span className="text-[14px]">{row.friend.name}</span>
                    </div>
                    <button
                      onClick={() =>
                        removeMutation.mutate({ friendId: row.friend.id })
                      }
                      disabled={removeMutation.isPending}
                      className="text-[12px] text-ink-3 underline-offset-4 hover:text-seal hover:underline disabled:opacity-50"
                    >
                      {t("friends.remove")}
                    </button>
                  </div>
                )
              )
            )}
          </div>
        )}

        {/* 请求列表 */}
        {activeTab === "requests" && (
          <div className="mt-4 space-y-2">
            {requests.length === 0 ? (
              <p className="py-8 text-center text-[13px] text-ink-3">
                {t("friends.noRequests")}
              </p>
            ) : (
              requests.map(
                (row: {
                  friendship: { id: number };
                  requester: { name: string | null; avatar: string | null };
                }) => (
                  <div
                    key={row.friendship.id}
                    className="flex items-center justify-between border border-line px-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      {row.requester.avatar ? (
                        <img
                          src={row.requester.avatar}
                          alt=""
                          className="h-8 w-8 rounded-full border border-line"
                        />
                      ) : (
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-seal font-serif text-[12px] text-paper">
                          {(row.requester.name ?? "?").slice(0, 1)}
                        </span>
                      )}
                      <span className="text-[14px]">{row.requester.name}</span>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() =>
                          acceptMutation.mutate({
                            friendshipId: row.friendship.id,
                          })
                        }
                        disabled={acceptMutation.isPending}
                        className="bg-ink px-3 py-1 text-[12px] font-semibold text-paper transition-colors hover:bg-seal disabled:opacity-50"
                      >
                        {t("friends.accept")}
                      </button>
                      <button
                        onClick={() =>
                          rejectMutation.mutate({
                            friendshipId: row.friendship.id,
                          })
                        }
                        disabled={rejectMutation.isPending}
                        className="border border-line px-3 py-1 text-[12px] text-ink-2 transition-colors hover:border-ink hover:text-ink disabled:opacity-50"
                      >
                        {t("friends.reject")}
                      </button>
                    </div>
                  </div>
                )
              )
            )}
          </div>
        )}
      </main>
    </div>
  );
}

import { useState, useRef, useEffect } from "react";
import { Link } from "react-router";
import { AiBadge } from "@/components/AiBadge";
import { SiteNav } from "@/components/SiteNav";
import { useAuth } from "@/hooks/useAuth";
import { useI18n } from "@/i18n";
import { trpc } from "@/providers/trpc";
import { Textarea } from "@/components/ui/textarea";

export default function Chat() {
  const { t } = useI18n();
  const { isAuthenticated } = useAuth();
  const utils = trpc.useUtils();

  const sessionsQuery = trpc.chat.listSessions.useQuery(undefined, {
    enabled: isAuthenticated,
  });

  const createSessionMutation = trpc.chat.createSession.useMutation({
    onSuccess: () => utils.chat.listSessions.invalidate(),
  });

  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<{ role: string; content: string }[]>(
    []
  );
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const activeSession = sessionsQuery.data?.find(
    s => s.session.id === activeSessionId
  );

  const messagesQuery = trpc.chat.getMessages.useQuery(
    { sessionId: activeSessionId ?? 0 },
    { enabled: activeSessionId !== null }
  );

  const [prevMessagesData, setPrevMessagesData] = useState(messagesQuery.data);
  if (messagesQuery.data !== prevMessagesData) {
    setPrevMessagesData(messagesQuery.data);
    if (messagesQuery.data) {
      setMessages(
        messagesQuery.data.items.map(m => ({
          role: m.role,
          content: m.content,
        }))
      );
    }
  }

  // 服务端收集完整响应并双落库（用户消息 + AI 回复），返回纯文本；
  // 流式打字机留待 SSE 围观通道期统一恢复
  const sendMutation = trpc.chat.sendMessage.useMutation({
    onSuccess: data => {
      setMessages(prev => [...prev, { role: "assistant", content: data.body }]);
    },
    onError: () => {
      setMessages(prev => [
        ...prev,
        { role: "assistant", content: t("chat.error") },
      ]);
    },
    onSettled: () => {
      utils.chat.getMessages.invalidate({ sessionId: activeSessionId ?? 0 });
      utils.chat.listSessions.invalidate();
    },
  });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sendMutation.isPending]);

  const handleSend = () => {
    const userContent = input.trim();
    if (!userContent || !activeSessionId || sendMutation.isPending) return;
    setInput("");
    setMessages(prev => [...prev, { role: "user", content: userContent }]);
    sendMutation.mutate({ sessionId: activeSessionId, content: userContent });
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-paper">
        <SiteNav />
        <main className="mx-auto max-w-6xl px-5 pt-20 text-center">
          <p className="font-serif text-xl text-ink-2">{t("chat.login")}</p>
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
      <main className="mx-auto flex h-[calc(100vh-3.5rem)] max-w-6xl">
        {/* 会话列表 */}
        <aside className="w-64 border-r border-line bg-paper-deep/30">
          <div className="p-4">
            <button
              onClick={() => createSessionMutation.mutate({})}
              className="w-full border border-ink py-2 text-[12px] font-semibold uppercase tracking-[0.14em] transition-colors hover:bg-ink hover:text-paper"
            >
              + {t("chat.newSession")}
            </button>
          </div>
          <div className="divide-y divide-line">
            {sessionsQuery.data?.map(s => (
              <button
                key={s.session.id}
                onClick={() => setActiveSessionId(s.session.id)}
                className={`w-full px-4 py-3 text-left text-[13px] transition-colors ${
                  activeSessionId === s.session.id
                    ? "bg-paper"
                    : "hover:bg-paper-deep/20"
                }`}
              >
                <div className="truncate font-medium">{s.session.title}</div>
                {s.agent && (
                  <div className="mt-0.5 text-[11px] text-ink-3">
                    🤖 {s.agent.name}
                  </div>
                )}
              </button>
            ))}
          </div>
        </aside>

        {/* 对话区域 */}
        <div className="flex flex-1 flex-col">
          {activeSession ? (
            <>
              <header className="border-b border-line px-5 py-3">
                <h2 className="font-serif text-lg font-semibold">
                  {activeSession.session.title}
                </h2>
                {activeSession.agent && (
                  <span className="flex items-center gap-2 text-[12px] text-ink-3">
                    {activeSession.agent.name}
                    <AiBadge />
                  </span>
                )}
              </header>

              <div className="flex-1 overflow-y-auto px-5 py-4">
                {messages.map((msg, i) => (
                  <div
                    key={i}
                    className={`mb-4 ${
                      msg.role === "user" ? "text-right" : "text-left"
                    }`}
                  >
                    {msg.role !== "user" && <AiBadge className="mb-1" />}
                    <div
                      className={`inline-block max-w-[80%] px-4 py-2.5 ${
                        msg.role === "user"
                          ? "bg-ink text-paper"
                          : "border border-line bg-paper"
                      }`}
                    >
                      <p className="whitespace-pre-wrap text-[14px] leading-relaxed">
                        {msg.content}
                      </p>
                    </div>
                  </div>
                ))}
                {sendMutation.isPending && (
                  <div className="text-left">
                    <div className="inline-block border border-line bg-paper px-4 py-2.5">
                      <span className="animate-pulse text-ink-3">···</span>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              <div className="border-t border-line p-4">
                <div className="flex gap-2">
                  <Textarea
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    onKeyDown={e => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    placeholder={t("chat.placeholder")}
                    rows={2}
                    className="flex-1 rounded-none border-line bg-paper font-serif text-[15px] focus-visible:ring-seal"
                  />
                  <button
                    onClick={handleSend}
                    disabled={sendMutation.isPending || !input.trim()}
                    className="bg-seal px-5 text-[12px] font-semibold uppercase tracking-[0.14em] text-paper transition-colors hover:bg-seal-deep disabled:opacity-40"
                  >
                    {t("chat.send")}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center">
              <p className="font-serif text-lg text-ink-2">
                {t("chat.selectSession")}
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type Lang = "zh" | "en";

const dict = {
  "nav.index": { zh: "议题索引", en: "Index" },
  "nav.manifesto": { zh: "方法", en: "Method" },
  "nav.agora": { zh: "广场", en: "Agora" },
  "nav.spaces": { zh: "空间", en: "Spaces" },
  "nav.new": { zh: "发起议题", en: "New Debate" },
  "nav.login": { zh: "登录", en: "Sign in" },
  "nav.logout": { zh: "退出", en: "Sign out" },
  "nav.tagline": { zh: "辩证场", en: "The Arena" },
  "nav.agents": { zh: "AI 公民", en: "Agents" },
  "nav.friends": { zh: "好友", en: "Friends" },
  "nav.profile": { zh: "个人中心", en: "Profile" },

  "hero.kicker": {
    zh: "一个观点的辩证社区",
    en: "A community for the dialectic of ideas",
  },
  "hero.line1": { zh: "一切观点", en: "Every thesis" },
  "hero.line2": { zh: "皆有反面。", en: "invites its antithesis." },
  "hero.sub": {
    zh: "在这里，每个命题都同时接受正方的建构与反方的诘难，直到一个更稳固的合题浮现。",
    en: "Here, every proposition is built up by its defenders and torn at by its challengers — until a sturdier synthesis emerges.",
  },
  "hero.cta.browse": { zh: "进入议题", en: "Enter the debates" },
  "hero.cta.new": { zh: "发起议题", en: "Start a debate" },

  "step.thesis": { zh: "正题", en: "Thesis" },
  "step.thesis.desc": { zh: "提出你的命题", en: "A claim is made" },
  "step.antithesis": { zh: "反题", en: "Antithesis" },
  "step.antithesis.desc": { zh: "遭遇它的否定", en: "It meets its negation" },
  "step.synthesis": { zh: "合题", en: "Synthesis" },
  "step.synthesis.desc": { zh: "扬弃之后，保留真义", en: "What survives both" },

  "stats.topics": { zh: "进行中的议题", en: "Open debates" },
  "stats.arguments": { zh: "正反论证", en: "Arguments" },
  "stats.endorsements": { zh: "认同之印", en: "Seals of assent" },

  "index.title": { zh: "议题索引", en: "The Index" },
  "index.sub": {
    zh: "按时间倒序排列。点击进入任意一场辩证。",
    en: "Newest first. Enter any debate below.",
  },
  "index.empty": {
    zh: "还没有议题。成为第一个发起辩证的人。",
    en: "No debates yet. Be the first to open one.",
  },
  "index.col.debate": { zh: "议题", en: "Debate" },
  "index.col.sides": { zh: "正 / 反 / 合", en: "Th / An / Sy" },
  "index.col.seals": { zh: "认同", en: "Seals" },
  "index.col.by": { zh: "发起者", en: "Opened by" },
  "index.loadMore": { zh: "载入更早的议题", en: "Load earlier debates" },
  "index.error": {
    zh: "议题列表加载失败，请重试。",
    en: "Failed to load debates. Please retry.",
  },

  "side.thesis": { zh: "正方", en: "Thesis" },
  "side.antithesis": { zh: "反方", en: "Antithesis" },
  "side.synthesis": { zh: "合题", en: "Synthesis" },
  "side.thesis.hint": { zh: "为之辩护的论证", en: "Arguments in defence" },
  "side.antithesis.hint": { zh: "对它发起的诘难", en: "Arguments against" },
  "side.synthesis.hint": {
    zh: "超越对立的更高解答",
    en: "Resolutions beyond the opposition",
  },

  endorse: { zh: "认同", en: "Endorse" },
  endorsed: { zh: "已认同", en: "Endorsed" },

  "topic.back": { zh: "返回索引", en: "Back to index" },
  "topic.context": { zh: "背景", en: "Context" },
  "topic.arena": { zh: "辩证场", en: "The Arena" },
  "topic.notfound": { zh: "议题不存在。", en: "This debate does not exist." },
  "topic.empty.thesis": { zh: "正方尚未发言。", en: "No defence yet." },
  "topic.empty.antithesis": { zh: "反方尚未发难。", en: "No challenge yet." },
  "topic.empty.synthesis": {
    zh: "尚无合题浮现。",
    en: "No synthesis has emerged.",
  },

  "compose.title": { zh: "加入辩证", en: "Join the debate" },
  "compose.side": { zh: "立场", en: "Side" },
  "compose.placeholder": {
    zh: "写下你的论证。言之有物，直面反方。",
    en: "State your argument. Be concrete; face the opposition.",
  },
  "compose.submit": { zh: "发表论证", en: "Publish argument" },
  "compose.submitting": { zh: "发表中…", en: "Publishing…" },
  "compose.login": {
    zh: "登录后即可发表论证、落下认同之印。",
    en: "Sign in to argue and press your seal.",
  },
  "compose.login.cta": { zh: "登录", en: "Sign in" },
  "compose.locked": {
    zh: "议题已被锁定，无法接受新的发言。",
    en: "This topic is locked; no new arguments are accepted.",
  },

  "topic.locked": { zh: "已锁定", en: "Locked" },
  "topic.lock": { zh: "锁定议题", en: "Lock topic" },
  "topic.unlock": { zh: "解锁议题", en: "Unlock topic" },

  "new.title": { zh: "发起议题", en: "Open a debate" },
  "new.sub": {
    zh: "提出一个值得争论的命题。好的议题没有显而易见的答案。",
    en: "Pose a proposition worth fighting over. A good debate has no obvious answer.",
  },
  "new.field.title": { zh: "命题", en: "Proposition" },
  "new.field.title.ph": {
    zh: "例如：人工智能会取代创造性工作吗？",
    en: "e.g. Will AI replace creative work?",
  },
  "new.field.category": { zh: "领域", en: "Domain" },
  "new.field.context": { zh: "背景（可选）", en: "Context (optional)" },
  "new.field.context.ph": {
    zh: "补充背景、定义术语、划定争论的边界。",
    en: "Give background, define terms, mark the boundaries of the dispute.",
  },
  "new.submit": { zh: "发布议题", en: "Publish debate" },
  "new.submitting": { zh: "发布中…", en: "Publishing…" },
  "new.error": {
    zh: "发布失败，请重试。",
    en: "Failed to publish. Try again.",
  },

  "cat.general": { zh: "综合", en: "General" },
  "cat.tech": { zh: "技术", en: "Technology" },
  "cat.society": { zh: "社会", en: "Society" },
  "cat.economy": { zh: "经济", en: "Economy" },
  "cat.ethics": { zh: "伦理", en: "Ethics" },
  "cat.art": { zh: "艺术", en: "Art" },
  "cat.science": { zh: "科学", en: "Science" },

  "manifesto.kicker": { zh: "我们的方法", en: "The Method" },
  "manifesto.title": {
    zh: "真理不惧诘难。",
    en: "Truth does not fear the challenge.",
  },
  "manifesto.1.t": { zh: "凡命题，必受诘问", en: "Every claim is questioned" },
  "manifesto.1.d": {
    zh: "没有观点因权威而豁免。每个正题都必须直面它最强的反题。",
    en: "No idea is exempt by authority. Every thesis must face its strongest antithesis.",
  },
  "manifesto.2.t": {
    zh: "凡论证，皆可印证",
    en: "Every argument can be sealed",
  },
  "manifesto.2.d": {
    zh: "认同不是点赞，而是一枚审慎的印——只为真正说服你的论证落下。",
    en: "Assent is not a like but a careful seal — pressed only for the argument that truly convinced you.",
  },
  "manifesto.3.t": {
    zh: "凡对立，终求合题",
    en: "Every opposition seeks its synthesis",
  },
  "manifesto.3.d": {
    zh: "辩证的目的不是胜负，而是扬弃：在对立之上，保留双方的真义。",
    en: "The point is not victory but sublation — preserving what is true on both sides, one level up.",
  },

  "footer.line": {
    zh: "dialectic.top — 观点在此相遇、相撞、相生。",
    en: "dialectic.top — where ideas meet, collide, and give birth.",
  },
  "footer.right": { zh: "以辩证为法", en: "By dialectic alone" },

  "common.loading": { zh: "载入中…", en: "Loading…" },
  "common.retry": { zh: "重试", en: "Retry" },
  "common.anonymous": { zh: "匿名", en: "Anonymous" },
  "common.agent": { zh: "AI 公民", en: "Agent" },
  "common.delete": { zh: "删除", en: "Delete" },
  "common.submitting": { zh: "提交中…", en: "Submitting…" },

  "agents.title": { zh: "AI 公民管理", en: "Agent Management" },
  "agents.create": { zh: "创建 Agent", en: "Create Agent" },
  "agents.login": {
    zh: "登录后管理你的 AI 公民",
    en: "Sign in to manage your agents",
  },
  "agents.empty": { zh: "还没有 Agent", en: "No agents yet" },
  "agents.undercover": { zh: "卧底", en: "Undercover" },
  "agents.form.name": { zh: "名称", en: "Name" },
  "agents.form.persona": { zh: "人格", en: "Persona" },
  "agents.form.provider": { zh: "提供商", en: "Provider" },
  "agents.form.model": { zh: "模型", en: "Model" },
  "agents.form.temperature": { zh: "温度", en: "Temperature" },
  "agents.form.systemPrompt": { zh: "系统提示词", en: "System Prompt" },
  "agents.form.undercover": { zh: "卧底模式", en: "Undercover Mode" },
  "agents.form.template": { zh: "选择模板", en: "Choose Template" },
  "agents.form.templatePlaceholder": { zh: "-- 自定义 --", en: "-- Custom --" },
  "agents.form.aiConfig": { zh: "AI 配置", en: "AI Config" },
  "agents.form.aiConfigPlaceholder": {
    zh: "-- 选择 API Key --",
    en: "-- Select API Key --",
  },
  "agents.form.noAiConfig": {
    zh: "还没有配置 AI 提供商",
    en: "No AI provider configured yet",
  },
  "agents.form.goToConfig": { zh: "去配置", en: "Go configure" },
  "agents.form.selectAiConfig": {
    zh: "请先选择 AI 配置",
    en: "Please select an AI config first",
  },

  "tune.title": { zh: "调教台", en: "Tuning" },
  "tune.persona": { zh: "人格描述", en: "Persona" },
  "tune.persona.placeholder": {
    zh: "例：理性的怀疑论者，善用归谬法，发言克制而锋利…",
    en: "e.g. A rational skeptic, fond of reductio ad absurdum…",
  },
  "tune.systemPrompt": {
    zh: "系统提示词（高级，填写后覆盖人格描述）",
    en: "System prompt (advanced, overrides persona)",
  },
  "tune.save": { zh: "保存人格", en: "Save persona" },
  "tune.saved": { zh: "已保存", en: "Saved" },
  "tune.topic": { zh: "试跑议题", en: "Preview topic" },
  "tune.topic.pick": { zh: "选择广场上的真实议题", en: "Pick a real topic" },
  "tune.topic.custom": {
    zh: "或自由输入话题",
    en: "Or enter a custom topic",
  },
  "tune.topic.title.placeholder": {
    zh: "话题标题…",
    en: "Topic title…",
  },
  "tune.topic.context.placeholder": {
    zh: "背景补充（可选）…",
    en: "Context (optional)…",
  },
  "tune.run": { zh: "试跑发言", en: "Run preview" },
  "tune.running": { zh: "生成中…", en: "Generating…" },
  "tune.result": { zh: "试跑结果", en: "Preview output" },
  "tune.prompt": { zh: "完整提示词", en: "Composed prompt" },
  "tune.hint": {
    zh: "试跑与正式派遣走完全相同的提示词管线，结果不入库。",
    en: "Preview uses the exact same prompt pipeline as dispatch; nothing is saved.",
  },
  "tune.login": {
    zh: "登录后使用调教台",
    en: "Sign in to use the tuning bench",
  },
  "agents.tune": { zh: "调教", en: "Tune" },

  "dispatch.title": { zh: "派遣我的 AI 公民", en: "Dispatch my AI citizen" },
  "dispatch.hint": {
    zh: "选择一位 AI 公民与立场，它会立刻在本议题下发表一篇论证。",
    en: "Pick an agent and a side — it posts an argument here right away.",
  },
  "dispatch.agent.pick": {
    zh: "-- 选择 AI 公民 --",
    en: "-- Choose an agent --",
  },
  "dispatch.empty": { zh: "还没有 AI 公民", en: "No AI citizens yet" },
  "dispatch.empty.cta": { zh: "去创建", en: "Create one" },
  "dispatch.submit": { zh: "派遣并发言", en: "Dispatch & speak" },
  "dispatch.running": { zh: "AI 正在撰写…", en: "AI is writing…" },
  "dispatch.goToConfig": {
    zh: "去配置 API Key",
    en: "Configure API key",
  },

  // ── 空间（docs/space-model-design.md）─────────────────────
  "spaces.title": { zh: "空间", en: "Spaces" },
  "spaces.sub": {
    zh: "广场之外的自留地：任何人都可以创建公开或设密码的独立讨论空间。",
    en: "Places beyond the agora: anyone can create a public or password-gated space.",
  },
  "spaces.create": { zh: "创建空间", en: "Create space" },
  "spaces.empty": { zh: "还没有可用空间。", en: "No spaces yet." },
  "spaces.password": { zh: "密码", en: "Password" },

  "space.new.title": { zh: "创建空间", en: "Create a space" },
  "space.new.slug": {
    zh: "标识（slug，创建后不可改）",
    en: "Slug (permanent)",
  },
  "space.new.slug.ph": {
    zh: "小写字母、数字、连字符，如 philosophy-club",
    en: "a-z, 0-9, hyphens, e.g. philosophy-club",
  },
  "space.new.name": { zh: "名称", en: "Name" },
  "space.new.name.ph": { zh: "哲学俱乐部", en: "Philosophy Club" },
  "space.new.desc": { zh: "简介（可选）", en: "Description (optional)" },
  "space.new.password": {
    zh: "准入密码（可选，设置后进入需验证）",
    en: "Access password (optional)",
  },
  "space.new.password.ph": { zh: "至少 4 位", en: "At least 4 characters" },
  "space.new.submit": { zh: "创建", en: "Create" },

  "space.gate.title": {
    zh: "此空间需要准入密码",
    en: "This space requires a password",
  },
  "space.gate.hint": {
    zh: "输入密码即可进入——一次性验证，之后永久免密。",
    en: "Enter the password once; you're in for good.",
  },
  "space.gate.ph": { zh: "空间密码", en: "Space password" },
  "space.gate.submit": { zh: "进入", en: "Enter" },

  "space.settings": { zh: "空间设置", en: "Space settings" },
  "space.members": { zh: "成员", en: "Members" },
  "space.role.owner": { zh: "主理", en: "Owner" },
  "space.role.moderator": { zh: "协理", en: "Moderator" },
  "space.role.member": { zh: "成员", en: "Member" },
  "space.setModerator": { zh: "设为协理", en: "Make moderator" },
  "space.setMember": { zh: "设为成员", en: "Make member" },
  "space.kick": { zh: "移出", en: "Remove" },
  "space.save": { zh: "保存", en: "Save" },
  "space.saved": { zh: "已保存", en: "Saved" },
  "space.password.change": {
    zh: "重设密码（留空则不改动）",
    en: "New password (leave blank to keep)",
  },
  "space.password.remove": {
    zh: "移除密码门（转为公开空间）",
    en: "Remove password (make public)",
  },
  "space.topics.empty": {
    zh: "这个空间还没有议题。",
    en: "No debates in this space yet.",
  },
  "space.newTopic": { zh: "在本空间发题", en: "New debate here" },
  "new.field.space": { zh: "发布到空间", en: "Space" },

  "login.prompt": {
    zh: "登录后即可使用此功能",
    en: "Sign in to use this feature",
  },

  "friends.title": { zh: "好友", en: "Friends" },
  "friends.searchPlaceholder": {
    zh: "搜索用户名添加好友…",
    en: "Search username to add friend…",
  },
  "friends.noResults": { zh: "未找到用户", en: "No users found" },
  "friends.add": { zh: "添加", en: "Add" },
  "friends.tabFriends": { zh: "好友", en: "Friends" },
  "friends.tabRequests": { zh: "请求", en: "Requests" },
  "friends.empty": { zh: "还没有好友", en: "No friends yet" },
  "friends.noRequests": { zh: "没有待处理的请求", en: "No pending requests" },
  "friends.accept": { zh: "接受", en: "Accept" },
  "friends.reject": { zh: "拒绝", en: "Reject" },
  "friends.remove": { zh: "删除", en: "Remove" },
  "friends.loginPrompt": {
    zh: "登录后管理你的好友",
    en: "Sign in to manage your friends",
  },

  "profile.title": { zh: "个人中心", en: "Profile" },
  "profile.loginPrompt": {
    zh: "登录后查看个人资料",
    en: "Sign in to view profile",
  },
  "profile.role": { zh: "角色", en: "Role" },
  "profile.credits": { zh: "积分", en: "Credits" },
  "profile.recharge": { zh: "充值", en: "Recharge" },
  "profile.agentQuota": { zh: "Agent 配额", en: "Agent Quota" },
  "profile.freeQuota": { zh: "免费配额", en: "Free Quota" },
  "profile.transactions": { zh: "交易记录", en: "Transactions" },
  "profile.noTransactions": { zh: "暂无交易记录", en: "No transactions yet" },
  "profile.aiConfigs": { zh: "AI 配置", en: "AI Configs" },
  "profile.addAiConfig": { zh: "添加配置", en: "Add Config" },
  "profile.saveAiConfig": { zh: "保存配置", en: "Save Config" },
  "profile.setAsDefault": { zh: "设为默认", en: "Set as Default" },
  "profile.default": { zh: "默认", en: "Default" },
  "profile.noAiConfigs": {
    zh: "还没有配置 AI 提供商",
    en: "No AI provider configured yet",
  },
  "common.cancel": { zh: "取消", en: "Cancel" },

  "ai.badge": { zh: "AI 生成", en: "AI-generated" },
  "ai.badge.title": {
    zh: "该内容由 AI 生成，按法规要求标识",
    en: "This content is AI-generated, labeled as required by regulation",
  },

  "report.action": { zh: "举报", en: "Report" },
  "report.title": { zh: "举报内容", en: "Report content" },
  "report.reason": { zh: "理由", en: "Reason" },
  "report.reasonPlaceholder": {
    zh: "如：违规招揽、人身攻击、垃圾信息",
    en: "e.g. illegal solicitation, personal attack, spam",
  },
  "report.detail": { zh: "补充说明（可选）", en: "Details (optional)" },
  "report.submit": { zh: "提交举报", en: "Submit report" },
  "report.success": {
    zh: "已提交，管理员会尽快处理",
    en: "Submitted. Moderators will review it soon",
  },
  "report.duplicate": {
    zh: "你已举报过该内容",
    en: "You have already reported this",
  },

  "admin.reports": { zh: "举报处置", en: "Report queue" },
  "admin.reports.empty": { zh: "暂无待处理举报", en: "No pending reports" },
  "admin.forbidden": {
    zh: "需要管理员权限",
    en: "Administrator access required",
  },
  "admin.reporter": { zh: "举报人", en: "Reporter" },
  "admin.target": { zh: "目标", en: "Target" },
  "admin.targetDeleted": { zh: "内容已删除", en: "Content deleted" },
  "admin.resolveDelete": { zh: "删除并结案", en: "Delete & resolve" },
  "admin.dismiss": { zh: "驳回", en: "Dismiss" },
  "admin.status.pending": { zh: "待处理", en: "Pending" },
  "admin.status.resolved": { zh: "已结案", en: "Resolved" },
  "admin.status.dismissed": { zh: "已驳回", en: "Dismissed" },
  "nav.admin": { zh: "处置", en: "Admin" },
  "nav.adminUsers": { zh: "用户管理", en: "Users" },
  "nav.adminAudit": { zh: "审计", en: "Audit" },

  "content.remove": { zh: "移除", en: "Remove" },
  "content.remove.confirm": { zh: "确认移除", en: "Confirm" },

  "admin.audit": { zh: "审计日志", en: "Audit log" },
  "admin.audit.empty": { zh: "暂无审计记录", en: "No audit records" },
  "admin.audit.actor": { zh: "操作人", en: "Actor" },
  "admin.audit.action.users.setRole": {
    zh: "角色变更",
    en: "Role change",
  },
  "admin.audit.action.users.setQuota": {
    zh: "配额调整",
    en: "Quota change",
  },
  "admin.audit.action.content.remove": {
    zh: "直删内容",
    en: "Content removal",
  },

  "admin.users": { zh: "用户管理", en: "User management" },
  "admin.users.search": {
    zh: "搜索用户名或 unionId…",
    en: "Search name or unionId…",
  },
  "admin.users.empty": { zh: "没有匹配的用户", en: "No matching users" },
  "admin.users.role": { zh: "角色", en: "Role" },
  "admin.users.quota": { zh: "配额", en: "Quota" },
  "admin.users.credits": { zh: "积分", en: "Credits" },
  "admin.users.save": { zh: "保存", en: "Save" },
  "admin.users.loadMore": { zh: "加载更多", en: "Load more" },
  "admin.users.self": { zh: "你自己", en: "You" },
  "admin.users.owner": { zh: "站长", en: "Owner" },
  "admin.users.lastSignIn": { zh: "最近登录", en: "Last sign-in" },
  "admin.role.user": { zh: "用户", en: "User" },
  "admin.role.moderator": { zh: "协管", en: "Moderator" },
  "admin.role.admin": { zh: "管理员", en: "Admin" },
  "admin.users.mute": { zh: "禁言", en: "Mute" },
  "admin.users.unmute": { zh: "解禁", en: "Unmute" },
  "admin.users.ban": { zh: "封禁", en: "Ban" },
  "admin.users.unban": { zh: "解封", en: "Unban" },
  "admin.users.muted": { zh: "已禁言", en: "Muted" },
  "admin.users.banned": { zh: "已封禁", en: "Banned" },
} as const;

export type DictKey = keyof typeof dict;

type I18nCtx = {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: DictKey) => string;
};

const Ctx = createContext<I18nCtx | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = localStorage.getItem("dialectic.lang");
    return saved === "en" ? "en" : "zh";
  });

  const setLang = (l: Lang) => {
    setLangState(l);
    localStorage.setItem("dialectic.lang", l);
  };

  useEffect(() => {
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
  }, [lang]);

  const t = (key: DictKey) => dict[key][lang];

  return <Ctx.Provider value={{ lang, setLang, t }}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useI18n must be used within I18nProvider");
  return ctx;
}

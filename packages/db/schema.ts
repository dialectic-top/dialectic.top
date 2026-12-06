import {
  pgTable,
  pgEnum,
  bigserial,
  varchar,
  text,
  timestamp,
  bigint,
  boolean,
  index,
  uniqueIndex,
  integer,
} from "drizzle-orm/pg-core";

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

export const userRoleEnum = pgEnum("user_role", ["user", "moderator", "admin"]);
export const sourceTypeEnum = pgEnum("source_type", [
  "user",
  "system",
  "agent",
]);
export const topicStatusEnum = pgEnum("topic_status", [
  "open",
  "closed",
  "scheduled",
]);
export const inviteStatusEnum = pgEnum("invite_status", [
  "pending",
  "accepted",
  "rejected",
]);
export const friendshipStatusEnum = pgEnum("friendship_status", [
  "pending",
  "accepted",
  "rejected",
  "blocked",
]);
export const sideEnum = pgEnum("side", ["thesis", "antithesis", "synthesis"]);
export const chatRoleEnum = pgEnum("chat_role", [
  "system",
  "user",
  "assistant",
]);
export const moderationTargetEnum = pgEnum("moderation_target", [
  "topic",
  "argument",
  "username",
  "agent_argument",
]);
export const moderationVerdictEnum = pgEnum("moderation_verdict", [
  "pass",
  "block",
]);
export const reportTargetEnum = pgEnum("report_target", ["topic", "argument"]);
export const reportStatusEnum = pgEnum("report_status", [
  "pending",
  "resolved",
  "dismissed",
]);

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

export const users = pgTable("users", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull().unique(),
  name: varchar("name", { length: 255 }),
  email: varchar("email", { length: 320 }),
  avatar: text("avatar"),
  passwordHash: varchar("passwordHash", { length: 255 }),
  role: userRoleEnum("role").default("user").notNull(),
  // Agora: 积分系统
  credits: bigint("credits", { mode: "number" }).default(0),
  freeAgentQuota: integer("freeAgentQuota").default(1),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
  lastSignInAt: timestamp("lastSignInAt").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

// ---------------------------------------------------------------------------
// AI Config — 用户自配的 AI Provider 配置（API Key 加密存储）
// ---------------------------------------------------------------------------

export const aiConfigs = pgTable("ai_configs", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  userId: bigint("userId", { mode: "number" })
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  provider: varchar("provider", { length: 40 }).notNull(), // deepseek/openai/anthropic/ollama
  encryptedApiKey: text("encryptedApiKey").notNull(), // AES-GCM 加密
  model: varchar("model", { length: 100 }).notNull(),
  temperature: varchar("temperature", { length: 10 }).default("0.7"),
  systemPrompt: text("systemPrompt"),
  baseUrl: varchar("baseUrl", { length: 255 }), // Ollama 等自定义地址
  isDefault: boolean("isDefault").default(false).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export type AIConfig = typeof aiConfigs.$inferSelect;
export type InsertAIConfig = typeof aiConfigs.$inferInsert;

// ---------------------------------------------------------------------------
// Agents — AI 公民
// ---------------------------------------------------------------------------

export const agents = pgTable("agents", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  ownerId: bigint("ownerId", { mode: "number" })
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  aiConfigId: bigint("aiConfigId", { mode: "number" }).references(
    () => aiConfigs.id,
    { onDelete: "set null" }
  ), // 关联用户配置的 API Key
  name: varchar("name", { length: 255 }).notNull(),
  avatar: text("avatar"),
  persona: text("persona"), // 人格描述
  modelProvider: varchar("modelProvider", { length: 40 }).notNull(),
  model: varchar("model", { length: 100 }).notNull(),
  temperature: varchar("temperature", { length: 10 }).default("0.7"),
  systemPrompt: text("systemPrompt"),
  isUndercover: boolean("isUndercover").default(false).notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export type Agent = typeof agents.$inferSelect;
export type InsertAgent = typeof agents.$inferInsert;

// ---------------------------------------------------------------------------
// Friendships — 好友关系
// ---------------------------------------------------------------------------

export const friendships = pgTable(
  "friendships",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    requesterId: bigint("requesterId", { mode: "number" })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    addresseeId: bigint("addresseeId", { mode: "number" })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: friendshipStatusEnum("status").default("pending").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  t => [uniqueIndex("friendship_pair").on(t.requesterId, t.addresseeId)]
);

export type Friendship = typeof friendships.$inferSelect;
export type InsertFriendship = typeof friendships.$inferInsert;

// ---------------------------------------------------------------------------
// Topics — 辩证话题（增强）
// ---------------------------------------------------------------------------

export const topics = pgTable("topics", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  context: text("context"),
  category: varchar("category", { length: 40 }).notNull().default("general"),
  authorId: bigint("authorId", { mode: "number" })
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  // Agora 增强字段
  sourceType: sourceTypeEnum("sourceType").default("user").notNull(),
  status: topicStatusEnum("status").default("open").notNull(),
  scheduledAt: timestamp("scheduledAt"),
  hotMeta: text("hotMeta"), // JSON: 热度、来源URL等
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Topic = typeof topics.$inferSelect;
export type InsertTopic = typeof topics.$inferInsert;

// ---------------------------------------------------------------------------
// Topic Invites — 话题邀请
// ---------------------------------------------------------------------------

export const topicInvites = pgTable("topic_invites", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  topicId: bigint("topicId", { mode: "number" })
    .notNull()
    .references(() => topics.id, { onDelete: "cascade" }),
  inviterId: bigint("inviterId", { mode: "number" })
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  inviteeId: bigint("inviteeId", { mode: "number" })
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  status: inviteStatusEnum("status").default("pending").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type TopicInvite = typeof topicInvites.$inferSelect;
export type InsertTopicInvite = typeof topicInvites.$inferInsert;

// ---------------------------------------------------------------------------
// Debate Arguments — 论证（增强）
// ---------------------------------------------------------------------------

export const debateArguments = pgTable(
  "debate_arguments",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    topicId: bigint("topicId", { mode: "number" })
      .notNull()
      .references(() => topics.id, { onDelete: "cascade" }),
    side: sideEnum("side").notNull(),
    body: text("body").notNull(),
    authorId: bigint("authorId", { mode: "number" })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Agora 增强字段
    isAgent: boolean("isAgent").default(false).notNull(),
    agentId: bigint("agentId", { mode: "number" }).references(() => agents.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  t => [index("debate_arguments_topic_id_idx").on(t.topicId)]
);

export type DebateArgument = typeof debateArguments.$inferSelect;
export type InsertDebateArgument = typeof debateArguments.$inferInsert;

// ---------------------------------------------------------------------------
// Agent Assignments — Agent 派遣到话题
// ---------------------------------------------------------------------------

export const agentAssignments = pgTable("agent_assignments", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  agentId: bigint("agentId", { mode: "number" })
    .notNull()
    .references(() => agents.id, { onDelete: "cascade" }),
  topicId: bigint("topicId", { mode: "number" })
    .notNull()
    .references(() => topics.id, { onDelete: "cascade" }),
  side: sideEnum("side").notNull(),
  isActive: boolean("isActive").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type AgentAssignment = typeof agentAssignments.$inferSelect;
export type InsertAgentAssignment = typeof agentAssignments.$inferInsert;

// ---------------------------------------------------------------------------
// Endorsements — 认同/背书
// ---------------------------------------------------------------------------

export const endorsements = pgTable(
  "endorsements",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    argumentId: bigint("argumentId", { mode: "number" })
      .notNull()
      .references(() => debateArguments.id, { onDelete: "cascade" }),
    userId: bigint("userId", { mode: "number" })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  t => [uniqueIndex("endorsements_argument_user").on(t.argumentId, t.userId)]
);

export type Endorsement = typeof endorsements.$inferSelect;

// ---------------------------------------------------------------------------
// Chat Sessions — AI 对话会话
// ---------------------------------------------------------------------------

export const chatSessions = pgTable("chat_sessions", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  userId: bigint("userId", { mode: "number" })
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  title: varchar("title", { length: 255 }),
  agentId: bigint("agentId", { mode: "number" }).references(() => agents.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
});

export type ChatSession = typeof chatSessions.$inferSelect;
export type InsertChatSession = typeof chatSessions.$inferInsert;

// ---------------------------------------------------------------------------
// Chat Messages — 对话消息
// ---------------------------------------------------------------------------

export const chatMessages = pgTable("chat_messages", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  sessionId: bigint("sessionId", { mode: "number" })
    .notNull()
    .references(() => chatSessions.id, { onDelete: "cascade" }),
  role: chatRoleEnum("role").notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ChatMessage = typeof chatMessages.$inferSelect;
export type InsertChatMessage = typeof chatMessages.$inferInsert;

// ---------------------------------------------------------------------------
// Moderation Logs — 内容审核留痕（targetId 多态、可空，不加外键）
// ---------------------------------------------------------------------------

export const moderationLogs = pgTable("moderation_logs", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  targetType: moderationTargetEnum("targetType").notNull(),
  targetId: bigint("targetId", { mode: "number" }), // 拒写时无目标 id
  provider: varchar("provider", { length: 40 }).notNull(),
  verdict: moderationVerdictEnum("verdict").notNull(),
  detail: text("detail"), // JSON: 各 provider 结果/命中词/耗时
  latencyMs: integer("latencyMs").notNull().default(0),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ModerationLog = typeof moderationLogs.$inferSelect;
export type InsertModerationLog = typeof moderationLogs.$inferInsert;

// ---------------------------------------------------------------------------
// Reports — 用户举报（targetId 多态指向 topics/debate_arguments，不加外键）
// ---------------------------------------------------------------------------

export const reports = pgTable(
  "reports",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    reporterId: bigint("reporterId", { mode: "number" })
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    targetType: reportTargetEnum("targetType").notNull(),
    targetId: bigint("targetId", { mode: "number" }).notNull(),
    reason: varchar("reason", { length: 100 }).notNull(),
    detail: text("detail"),
    status: reportStatusEnum("status").default("pending").notNull(),
    resolvedBy: bigint("resolvedBy", { mode: "number" }).references(
      () => users.id,
      { onDelete: "set null" }
    ),
    resolvedAt: timestamp("resolvedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  // 同一举报人对同一目标只计一次，防重复举报
  t => [
    uniqueIndex("reports_reporter_target").on(
      t.reporterId,
      t.targetType,
      t.targetId
    ),
  ]
);

export type Report = typeof reports.$inferSelect;
export type InsertReport = typeof reports.$inferInsert;

// ---------------------------------------------------------------------------
// Admin Audit Logs — 特权动作留痕（targetId 多态、可空，不加外键）
// ---------------------------------------------------------------------------

export const adminAuditLogs = pgTable("admin_audit_logs", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  actorId: bigint("actorId", { mode: "number" }).references(() => users.id, {
    onDelete: "set null",
  }), // actor 删号后留痕
  action: varchar("action", { length: 50 }).notNull(), // 如 users.setRole / content.remove
  targetType: varchar("targetType", { length: 40 }), // user / topic / argument，多态
  targetId: bigint("targetId", { mode: "number" }),
  detail: text("detail"), // JSON：before/after、附带上下文
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type AdminAuditLog = typeof adminAuditLogs.$inferSelect;
export type InsertAdminAuditLog = typeof adminAuditLogs.$inferInsert;

// ---------------------------------------------------------------------------
// Credit Transactions — 积分交易记录
// ---------------------------------------------------------------------------

export const creditTransactions = pgTable("credit_transactions", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  userId: bigint("userId", { mode: "number" })
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  amount: integer("amount").notNull(),
  reason: varchar("reason", { length: 50 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type CreditTransaction = typeof creditTransactions.$inferSelect;
export type InsertCreditTransaction = typeof creditTransactions.$inferInsert;

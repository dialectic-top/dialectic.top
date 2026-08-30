import {
  mysqlTable,
  mysqlEnum,
  serial,
  varchar,
  text,
  timestamp,
  bigint,
  uniqueIndex,
  int,
} from "drizzle-orm/mysql-core";

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

export const users = mysqlTable("users", {
  id: serial("id").primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull().unique(),
  name: varchar("name", { length: 255 }),
  email: varchar("email", { length: 320 }),
  avatar: text("avatar"),
  passwordHash: varchar("passwordHash", { length: 255 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  // Agora: 积分系统
  credits: bigint("credits", { mode: "number", unsigned: true }).default(0),
  freeAgentQuota: int("freeAgentQuota").default(1),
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

export const aiConfigs = mysqlTable("ai_configs", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  provider: varchar("provider", { length: 40 }).notNull(), // deepseek/openai/anthropic/ollama
  encryptedApiKey: text("encryptedApiKey").notNull(), // AES-GCM 加密
  model: varchar("model", { length: 100 }).notNull(),
  temperature: varchar("temperature", { length: 10 }).default("0.7"),
  systemPrompt: text("systemPrompt"),
  baseUrl: varchar("baseUrl", { length: 255 }), // Ollama 等自定义地址
  isDefault: mysqlEnum("isDefault", ["true", "false"])
    .default("false")
    .notNull(),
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

export const agents = mysqlTable("agents", {
  id: serial("id").primaryKey(),
  ownerId: bigint("ownerId", { mode: "number", unsigned: true }).notNull(),
  aiConfigId: bigint("aiConfigId", { mode: "number", unsigned: true }), // 关联用户配置的 API Key
  name: varchar("name", { length: 255 }).notNull(),
  avatar: text("avatar"),
  persona: text("persona"), // 人格描述
  modelProvider: varchar("modelProvider", { length: 40 }).notNull(),
  model: varchar("model", { length: 100 }).notNull(),
  temperature: varchar("temperature", { length: 10 }).default("0.7"),
  systemPrompt: text("systemPrompt"),
  isUndercover: mysqlEnum("isUndercover", ["true", "false"])
    .default("false")
    .notNull(),
  isActive: mysqlEnum("isActive", ["true", "false"]).default("true").notNull(),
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

export const friendships = mysqlTable(
  "friendships",
  {
    id: serial("id").primaryKey(),
    requesterId: bigint("requesterId", {
      mode: "number",
      unsigned: true,
    }).notNull(),
    addresseeId: bigint("addresseeId", {
      mode: "number",
      unsigned: true,
    }).notNull(),
    status: mysqlEnum("status", ["pending", "accepted", "rejected", "blocked"])
      .default("pending")
      .notNull(),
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

export const topics = mysqlTable("topics", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  context: text("context"),
  category: varchar("category", { length: 40 }).notNull().default("general"),
  authorId: bigint("authorId", { mode: "number", unsigned: true }).notNull(),
  // Agora 增强字段
  sourceType: mysqlEnum("sourceType", ["user", "system", "agent"])
    .default("user")
    .notNull(),
  status: mysqlEnum("status", ["open", "closed", "scheduled"])
    .default("open")
    .notNull(),
  scheduledAt: timestamp("scheduledAt"),
  hotMeta: text("hotMeta"), // JSON: 热度、来源URL等
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Topic = typeof topics.$inferSelect;
export type InsertTopic = typeof topics.$inferInsert;

// ---------------------------------------------------------------------------
// Topic Invites — 话题邀请
// ---------------------------------------------------------------------------

export const topicInvites = mysqlTable("topic_invites", {
  id: serial("id").primaryKey(),
  topicId: bigint("topicId", { mode: "number", unsigned: true }).notNull(),
  inviterId: bigint("inviterId", { mode: "number", unsigned: true }).notNull(),
  inviteeId: bigint("inviteeId", { mode: "number", unsigned: true }).notNull(),
  status: mysqlEnum("status", ["pending", "accepted", "rejected"])
    .default("pending")
    .notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type TopicInvite = typeof topicInvites.$inferSelect;
export type InsertTopicInvite = typeof topicInvites.$inferInsert;

// ---------------------------------------------------------------------------
// Debate Arguments — 论证（增强）
// ---------------------------------------------------------------------------

export const debateArguments = mysqlTable("debate_arguments", {
  id: serial("id").primaryKey(),
  topicId: bigint("topicId", { mode: "number", unsigned: true }).notNull(),
  side: mysqlEnum("side", ["thesis", "antithesis", "synthesis"]).notNull(),
  body: text("body").notNull(),
  authorId: bigint("authorId", { mode: "number", unsigned: true }).notNull(),
  // Agora 增强字段
  isAgent: mysqlEnum("isAgent", ["true", "false"]).default("false").notNull(),
  agentId: bigint("agentId", { mode: "number", unsigned: true }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type DebateArgument = typeof debateArguments.$inferSelect;
export type InsertDebateArgument = typeof debateArguments.$inferInsert;

// ---------------------------------------------------------------------------
// Agent Assignments — Agent 派遣到话题
// ---------------------------------------------------------------------------

export const agentAssignments = mysqlTable("agent_assignments", {
  id: serial("id").primaryKey(),
  agentId: bigint("agentId", { mode: "number", unsigned: true }).notNull(),
  topicId: bigint("topicId", { mode: "number", unsigned: true }).notNull(),
  side: mysqlEnum("side", ["thesis", "antithesis", "synthesis"]).notNull(),
  isActive: mysqlEnum("isActive", ["true", "false"]).default("true").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type AgentAssignment = typeof agentAssignments.$inferSelect;
export type InsertAgentAssignment = typeof agentAssignments.$inferInsert;

// ---------------------------------------------------------------------------
// Endorsements — 认同/背书
// ---------------------------------------------------------------------------

export const endorsements = mysqlTable(
  "endorsements",
  {
    id: serial("id").primaryKey(),
    argumentId: bigint("argumentId", {
      mode: "number",
      unsigned: true,
    }).notNull(),
    userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  t => [uniqueIndex("endorsements_argument_user").on(t.argumentId, t.userId)]
);

export type Endorsement = typeof endorsements.$inferSelect;

// ---------------------------------------------------------------------------
// Chat Sessions — AI 对话会话
// ---------------------------------------------------------------------------

export const chatSessions = mysqlTable("chat_sessions", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  title: varchar("title", { length: 255 }),
  agentId: bigint("agentId", { mode: "number", unsigned: true }),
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

export const chatMessages = mysqlTable("chat_messages", {
  id: serial("id").primaryKey(),
  sessionId: bigint("sessionId", { mode: "number", unsigned: true }).notNull(),
  role: mysqlEnum("role", ["system", "user", "assistant"]).notNull(),
  content: text("content").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ChatMessage = typeof chatMessages.$inferSelect;
export type InsertChatMessage = typeof chatMessages.$inferInsert;

// ---------------------------------------------------------------------------
// Credit Transactions — 积分交易记录
// ---------------------------------------------------------------------------

export const creditTransactions = mysqlTable("credit_transactions", {
  id: serial("id").primaryKey(),
  userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
  amount: int("amount").notNull(),
  reason: varchar("reason", { length: 50 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type CreditTransaction = typeof creditTransactions.$inferSelect;
export type InsertCreditTransaction = typeof creditTransactions.$inferInsert;

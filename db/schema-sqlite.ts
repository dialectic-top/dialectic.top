/**
 * SQLite mirror of schema.ts — used only when DB_DRIVER=sqlite (local testing
 * or platform-MySQL outage fallback). Column names and semantics must stay
 * in lockstep with db/schema.ts.
 */
import {
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  unionId: text("unionId").notNull().unique(),
  name: text("name"),
  email: text("email"),
  avatar: text("avatar"),
  passwordHash: text("passwordHash"),
  role: text("role", { enum: ["user", "admin"] })
    .notNull()
    .default("user"),
  // Agora: 积分系统
  credits: integer("credits", { mode: "number" }).default(0),
  freeAgentQuota: integer("freeAgentQuota", { mode: "number" }).default(1),
  createdAt: integer("createdAt", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updatedAt", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  lastSignInAt: integer("lastSignInAt", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ---------------------------------------------------------------------------
// AI Configs
// ---------------------------------------------------------------------------

export const aiConfigs = sqliteTable("ai_configs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  provider: text("provider", {
    enum: ["deepseek", "openai", "anthropic", "ollama"],
  }).notNull(),
  encryptedApiKey: text("encryptedApiKey").notNull(),
  model: text("model").notNull(),
  temperature: text("temperature").default("0.7"),
  systemPrompt: text("systemPrompt"),
  baseUrl: text("baseUrl"),
  isDefault: text("isDefault", { enum: ["true", "false"] })
    .notNull()
    .default("false"),
  createdAt: integer("createdAt", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updatedAt", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ---------------------------------------------------------------------------
// Agents
// ---------------------------------------------------------------------------

export const agents = sqliteTable("agents", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerId: integer("ownerId").notNull(),
  aiConfigId: integer("aiConfigId"), // 关联用户配置的 API Key
  name: text("name").notNull(),
  avatar: text("avatar"),
  persona: text("persona"),
  modelProvider: text("modelProvider", {
    enum: ["deepseek", "openai", "anthropic", "ollama"],
  }).notNull(),
  model: text("model").notNull(),
  temperature: text("temperature").default("0.7"),
  systemPrompt: text("systemPrompt"),
  isUndercover: text("isUndercover", { enum: ["true", "false"] })
    .notNull()
    .default("false"),
  isActive: text("isActive", { enum: ["true", "false"] })
    .notNull()
    .default("true"),
  createdAt: integer("createdAt", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updatedAt", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ---------------------------------------------------------------------------
// Friendships
// ---------------------------------------------------------------------------

export const friendships = sqliteTable(
  "friendships",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    requesterId: integer("requesterId").notNull(),
    addresseeId: integer("addresseeId").notNull(),
    status: text("status", {
      enum: ["pending", "accepted", "rejected", "blocked"],
    })
      .notNull()
      .default("pending"),
    createdAt: integer("createdAt", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updatedAt", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  t => [uniqueIndex("friendship_pair").on(t.requesterId, t.addresseeId)]
);

// ---------------------------------------------------------------------------
// Topics
// ---------------------------------------------------------------------------

export const topics = sqliteTable("topics", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  context: text("context"),
  category: text("category").notNull().default("general"),
  authorId: integer("authorId").notNull(),
  // Agora 增强字段
  sourceType: text("sourceType", { enum: ["user", "system", "agent"] })
    .notNull()
    .default("user"),
  status: text("status", { enum: ["open", "closed", "scheduled"] })
    .notNull()
    .default("open"),
  scheduledAt: integer("scheduledAt", { mode: "timestamp_ms" }),
  hotMeta: text("hotMeta"),
  createdAt: integer("createdAt", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ---------------------------------------------------------------------------
// Topic Invites
// ---------------------------------------------------------------------------

export const topicInvites = sqliteTable("topic_invites", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  topicId: integer("topicId").notNull(),
  inviterId: integer("inviterId").notNull(),
  inviteeId: integer("inviteeId").notNull(),
  status: text("status", { enum: ["pending", "accepted", "rejected"] })
    .notNull()
    .default("pending"),
  createdAt: integer("createdAt", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ---------------------------------------------------------------------------
// Debate Arguments
// ---------------------------------------------------------------------------

export const debateArguments = sqliteTable("debate_arguments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  topicId: integer("topicId").notNull(),
  side: text("side", { enum: ["thesis", "antithesis", "synthesis"] }).notNull(),
  body: text("body").notNull(),
  authorId: integer("authorId").notNull(),
  // Agora 增强字段
  isAgent: text("isAgent", { enum: ["true", "false"] })
    .notNull()
    .default("false"),
  agentId: integer("agentId"),
  createdAt: integer("createdAt", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ---------------------------------------------------------------------------
// Agent Assignments
// ---------------------------------------------------------------------------

export const agentAssignments = sqliteTable("agent_assignments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  agentId: integer("agentId").notNull(),
  topicId: integer("topicId").notNull(),
  side: text("side", { enum: ["thesis", "antithesis", "synthesis"] }).notNull(),
  isActive: text("isActive", { enum: ["true", "false"] })
    .notNull()
    .default("true"),
  createdAt: integer("createdAt", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ---------------------------------------------------------------------------
// Endorsements
// ---------------------------------------------------------------------------

export const endorsements = sqliteTable(
  "endorsements",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    argumentId: integer("argumentId").notNull(),
    userId: integer("userId").notNull(),
    createdAt: integer("createdAt", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  t => [uniqueIndex("endorsements_argument_user").on(t.argumentId, t.userId)]
);

// ---------------------------------------------------------------------------
// Chat Sessions
// ---------------------------------------------------------------------------

export const chatSessions = sqliteTable("chat_sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  title: text("title"),
  agentId: integer("agentId"),
  createdAt: integer("createdAt", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updatedAt", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ---------------------------------------------------------------------------
// Chat Messages
// ---------------------------------------------------------------------------

export const chatMessages = sqliteTable("chat_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sessionId: integer("sessionId").notNull(),
  role: text("role", { enum: ["system", "user", "assistant"] }).notNull(),
  content: text("content").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ---------------------------------------------------------------------------
// Credit Transactions
// ---------------------------------------------------------------------------

export const creditTransactions = sqliteTable("credit_transactions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("userId").notNull(),
  amount: integer("amount").notNull(),
  reason: text("reason").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

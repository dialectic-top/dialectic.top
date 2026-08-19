import {
  mysqlTable,
  mysqlEnum,
  serial,
  varchar,
  text,
  timestamp,
  bigint,
  uniqueIndex,
} from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
  id: serial("id").primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull().unique(),
  name: varchar("name", { length: 255 }),
  email: varchar("email", { length: 320 }),
  avatar: text("avatar"),
  // Only set for local username/password accounts (unionId = "local:<name>").
  // OAuth identities (Kimi, GitHub) leave this NULL.
  passwordHash: varchar("passwordHash", { length: 255 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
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
// Dialectic — debate domain
// ---------------------------------------------------------------------------

export const topics = mysqlTable("topics", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  context: text("context"),
  category: varchar("category", { length: 40 }).notNull().default("general"),
  authorId: bigint("authorId", { mode: "number", unsigned: true }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Topic = typeof topics.$inferSelect;
export type InsertTopic = typeof topics.$inferInsert;

export const debateArguments = mysqlTable("debate_arguments", {
  id: serial("id").primaryKey(),
  topicId: bigint("topicId", { mode: "number", unsigned: true }).notNull(),
  side: mysqlEnum("side", ["thesis", "antithesis", "synthesis"]).notNull(),
  body: text("body").notNull(),
  authorId: bigint("authorId", { mode: "number", unsigned: true }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type DebateArgument = typeof debateArguments.$inferSelect;
export type InsertDebateArgument = typeof debateArguments.$inferInsert;

export const endorsements = mysqlTable(
  "endorsements",
  {
    id: serial("id").primaryKey(),
    argumentId: bigint("argumentId", { mode: "number", unsigned: true })
      .notNull(),
    userId: bigint("userId", { mode: "number", unsigned: true }).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (t) => [uniqueIndex("endorsements_argument_user").on(t.argumentId, t.userId)],
);

export type Endorsement = typeof endorsements.$inferSelect;

/**
 * SQLite mirror of schema.ts — used only when DB_DRIVER=sqlite (local testing
 * or platform-MySQL outage fallback). Column names and semantics must stay
 * in lockstep with db/schema.ts.
 */
import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  unionId: text("unionId").notNull().unique(),
  name: text("name"),
  email: text("email"),
  avatar: text("avatar"),
  // Only set for local username/password accounts (unionId = "local:<name>").
  passwordHash: text("passwordHash"),
  role: text("role", { enum: ["user", "admin"] }).notNull().default("user"),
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

export const topics = sqliteTable("topics", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  context: text("context"),
  category: text("category").notNull().default("general"),
  authorId: integer("authorId").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const debateArguments = sqliteTable("debate_arguments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  topicId: integer("topicId").notNull(),
  side: text("side", { enum: ["thesis", "antithesis", "synthesis"] }).notNull(),
  body: text("body").notNull(),
  authorId: integer("authorId").notNull(),
  createdAt: integer("createdAt", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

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
  (t) => [uniqueIndex("endorsements_argument_user").on(t.argumentId, t.userId)],
);

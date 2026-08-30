import { relations } from "drizzle-orm";
import {
  users,
  agents,
  aiConfigs,
  friendships,
  topics,
  topicInvites,
  debateArguments,
  agentAssignments,
  chatSessions,
  chatMessages,
  creditTransactions,
} from "./schema";

export const usersRelations = relations(users, ({ many }) => ({
  agents: many(agents),
  aiConfigs: many(aiConfigs),
  friendshipsSent: many(friendships),
  friendshipsReceived: many(friendships),
  topics: many(topics),
  chatSessions: many(chatSessions),
  creditTransactions: many(creditTransactions),
}));

export const agentsRelations = relations(agents, ({ one, many }) => ({
  owner: one(users, { fields: [agents.ownerId], references: [users.id] }),
  assignments: many(agentAssignments),
  chatSessions: many(chatSessions),
}));

export const aiConfigsRelations = relations(aiConfigs, ({ one }) => ({
  user: one(users, { fields: [aiConfigs.userId], references: [users.id] }),
}));

export const topicsRelations = relations(topics, ({ one, many }) => ({
  author: one(users, { fields: [topics.authorId], references: [users.id] }),
  arguments: many(debateArguments),
  invites: many(topicInvites),
  agentAssignments: many(agentAssignments),
}));

export const debateArgumentsRelations = relations(
  debateArguments,
  ({ one }) => ({
    topic: one(topics, {
      fields: [debateArguments.topicId],
      references: [topics.id],
    }),
  })
);

export const agentAssignmentsRelations = relations(
  agentAssignments,
  ({ one }) => ({
    agent: one(agents, {
      fields: [agentAssignments.agentId],
      references: [agents.id],
    }),
    topic: one(topics, {
      fields: [agentAssignments.topicId],
      references: [topics.id],
    }),
  })
);

export const chatSessionsRelations = relations(
  chatSessions,
  ({ one, many }) => ({
    user: one(users, { fields: [chatSessions.userId], references: [users.id] }),
    agent: one(agents, {
      fields: [chatSessions.agentId],
      references: [agents.id],
    }),
    messages: many(chatMessages),
  })
);

export const chatMessagesRelations = relations(chatMessages, ({ one }) => ({
  session: one(chatSessions, {
    fields: [chatMessages.sessionId],
    references: [chatSessions.id],
  }),
}));

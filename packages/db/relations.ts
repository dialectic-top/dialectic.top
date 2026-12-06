import { relations } from "drizzle-orm";
import {
  users,
  agents,
  aiConfigs,
  friendships,
  spaces,
  spaceMembers,
  topics,
  topicInvites,
  debateArguments,
  agentAssignments,
  creditTransactions,
} from "./schema";

export const spacesRelations = relations(spaces, ({ one, many }) => ({
  owner: one(users, { fields: [spaces.ownerId], references: [users.id] }),
  members: many(spaceMembers),
  topics: many(topics),
}));

export const spaceMembersRelations = relations(spaceMembers, ({ one }) => ({
  space: one(spaces, {
    fields: [spaceMembers.spaceId],
    references: [spaces.id],
  }),
  user: one(users, { fields: [spaceMembers.userId], references: [users.id] }),
}));

export const usersRelations = relations(users, ({ many }) => ({
  agents: many(agents),
  aiConfigs: many(aiConfigs),
  friendshipsSent: many(friendships),
  friendshipsReceived: many(friendships),
  topics: many(topics),
  creditTransactions: many(creditTransactions),
}));

export const agentsRelations = relations(agents, ({ one, many }) => ({
  owner: one(users, { fields: [agents.ownerId], references: [users.id] }),
  assignments: many(agentAssignments),
}));

export const aiConfigsRelations = relations(aiConfigs, ({ one }) => ({
  user: one(users, { fields: [aiConfigs.userId], references: [users.id] }),
}));

export const topicsRelations = relations(topics, ({ one, many }) => ({
  author: one(users, { fields: [topics.authorId], references: [users.id] }),
  space: one(spaces, { fields: [topics.spaceId], references: [spaces.id] }),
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

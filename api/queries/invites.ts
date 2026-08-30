/**
 * 邀请查询层
 */
import { eq, and } from "drizzle-orm";
import { schema } from "./active";
import { getDb } from "./connection";

const { topicInvites, topics, users } = schema;

// ---------------------------------------------------------------------------
// CRUD
// ---------------------------------------------------------------------------

export async function createInvite(data: {
  topicId: number;
  inviterId: number;
  inviteeId: number;
}) {
  const result = await getDb().insert(topicInvites).values({
    topicId: data.topicId,
    inviterId: data.inviterId,
    inviteeId: data.inviteeId,
    status: "pending",
  });
  return result;
}

export async function acceptInvite(inviteId: number, inviteeId: number) {
  await getDb()
    .update(topicInvites)
    .set({ status: "accepted" })
    .where(
      and(
        eq(topicInvites.id, inviteId),
        eq(topicInvites.inviteeId, inviteeId),
        eq(topicInvites.status, "pending")
      )
    );
}

export async function rejectInvite(inviteId: number, inviteeId: number) {
  await getDb()
    .update(topicInvites)
    .set({ status: "rejected" })
    .where(
      and(
        eq(topicInvites.id, inviteId),
        eq(topicInvites.inviteeId, inviteeId),
        eq(topicInvites.status, "pending")
      )
    );
}

// ---------------------------------------------------------------------------
// 查询
// ---------------------------------------------------------------------------

export async function listReceivedInvites(inviteeId: number) {
  return getDb()
    .select({
      invite: topicInvites,
      topic: topics,
      inviter: { name: users.name, avatar: users.avatar },
    })
    .from(topicInvites)
    .innerJoin(topics, eq(topicInvites.topicId, topics.id))
    .innerJoin(users, eq(topicInvites.inviterId, users.id))
    .where(eq(topicInvites.inviteeId, inviteeId))
    .orderBy(topicInvites.createdAt);
}

export async function listSentInvites(inviterId: number) {
  return getDb()
    .select({
      invite: topicInvites,
      topic: topics,
      invitee: { name: users.name, avatar: users.avatar },
    })
    .from(topicInvites)
    .innerJoin(topics, eq(topicInvites.topicId, topics.id))
    .innerJoin(users, eq(topicInvites.inviteeId, users.id))
    .where(eq(topicInvites.inviterId, inviterId))
    .orderBy(topicInvites.createdAt);
}

export async function getInvite(inviteId: number, userId: number) {
  const rows = await getDb()
    .select()
    .from(topicInvites)
    .where(
      and(eq(topicInvites.id, inviteId), eq(topicInvites.inviteeId, userId))
    )
    .limit(1);
  return rows.at(0);
}

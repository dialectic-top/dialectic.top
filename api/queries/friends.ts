/**
 * 好友查询层
 */
import { eq, and, or, sql } from "drizzle-orm";
import { schema } from "./active";
import { getDb } from "./connection";

const { friendships, users } = schema;

// ---------------------------------------------------------------------------
// CRUD
// ---------------------------------------------------------------------------

export async function createFriendRequest(data: {
  requesterId: number;
  addresseeId: number;
}) {
  try {
    await getDb().insert(friendships).values({
      requesterId: data.requesterId,
      addresseeId: data.addresseeId,
      status: "pending",
    });
    return { success: true as const };
  } catch {
    // 唯一键冲突：已存在关系
    return { success: false as const, error: "ALREADY_EXISTS" as const };
  }
}

export async function acceptFriendRequest(
  friendshipId: number,
  addresseeId: number
) {
  await getDb()
    .update(friendships)
    .set({ status: "accepted" })
    .where(
      and(
        eq(friendships.id, friendshipId),
        eq(friendships.addresseeId, addresseeId),
        eq(friendships.status, "pending")
      )
    );
}

export async function rejectFriendRequest(
  friendshipId: number,
  addresseeId: number
) {
  await getDb()
    .update(friendships)
    .set({ status: "rejected" })
    .where(
      and(
        eq(friendships.id, friendshipId),
        eq(friendships.addresseeId, addresseeId),
        eq(friendships.status, "pending")
      )
    );
}

export async function removeFriend(userId: number, friendId: number) {
  await getDb()
    .delete(friendships)
    .where(
      or(
        and(
          eq(friendships.requesterId, userId),
          eq(friendships.addresseeId, friendId)
        ),
        and(
          eq(friendships.requesterId, friendId),
          eq(friendships.addresseeId, userId)
        )
      )
    );
}

// ---------------------------------------------------------------------------
// 查询
// ---------------------------------------------------------------------------

export async function listFriends(userId: number) {
  // 查询双向 accepted 关系
  const rows = await getDb()
    .select({
      friendship: friendships,
      friend: { id: users.id, name: users.name, avatar: users.avatar },
    })
    .from(friendships)
    .innerJoin(
      users,
      or(
        and(
          eq(friendships.requesterId, userId),
          eq(friendships.addresseeId, users.id)
        ),
        and(
          eq(friendships.addresseeId, userId),
          eq(friendships.requesterId, users.id)
        )
      )
    )
    .where(
      and(
        eq(friendships.status, "accepted"),
        or(
          eq(friendships.requesterId, userId),
          eq(friendships.addresseeId, userId)
        )
      )
    )
    .orderBy(friendships.updatedAt);

  return rows;
}

export async function listPendingRequests(userId: number) {
  // 收到的待处理请求
  return getDb()
    .select({
      friendship: friendships,
      requester: { id: users.id, name: users.name, avatar: users.avatar },
    })
    .from(friendships)
    .innerJoin(users, eq(friendships.requesterId, users.id))
    .where(
      and(
        eq(friendships.addresseeId, userId),
        eq(friendships.status, "pending")
      )
    )
    .orderBy(friendships.createdAt);
}

export async function searchUsers(query: string, excludeUserId: number) {
  // 搜索用户（添加好友用）
  return getDb()
    .select({
      id: users.id,
      name: users.name,
      avatar: users.avatar,
    })
    .from(users)
    .where(
      and(
        sql`${users.name} LIKE ${"%" + query + "%"}`,
        sql`${users.id} != ${excludeUserId}`
      )
    )
    .limit(20);
}

export async function getFriendship(userId1: number, userId2: number) {
  const rows = await getDb()
    .select()
    .from(friendships)
    .where(
      or(
        and(
          eq(friendships.requesterId, userId1),
          eq(friendships.addresseeId, userId2)
        ),
        and(
          eq(friendships.requesterId, userId2),
          eq(friendships.addresseeId, userId1)
        )
      )
    )
    .limit(1);
  return rows.at(0);
}

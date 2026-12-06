/**
 * 好友 + 话题邀请查询层测试
 */
import { describe, expect, it, beforeAll } from "vitest";
import { setupTestDb, createTestUser } from "./test-utils";

const { getDb, schema } = await setupTestDb();
const friends = await import("./queries/friends");
const invites = await import("./queries/invites");
const debate = await import("./queries/debate");

let alice: number;
let bob: number;
let carol: number;

beforeAll(async () => {
  alice = await createTestUser(getDb, schema, "local:alice", "Alice");
  bob = await createTestUser(getDb, schema, "local:bob", "Bob");
  carol = await createTestUser(getDb, schema, "local:carol", "Carol");
});

describe("好友关系", () => {
  it("发起申请，重复申请被唯一键拦下", async () => {
    const first = await friends.createFriendRequest({
      requesterId: alice,
      addresseeId: bob,
    });
    expect(first.success).toBe(true);

    const dup = await friends.createFriendRequest({
      requesterId: alice,
      addresseeId: bob,
    });
    expect(dup.success).toBe(false);
    expect(dup.success === false && dup.error).toBe("ALREADY_EXISTS");
  });

  it("待处理列表只对被申请方可见", async () => {
    const pendingBob = await friends.listPendingRequests(bob);
    expect(pendingBob).toHaveLength(1);
    expect(pendingBob[0].requester.name).toBe("Alice");
    expect(await friends.listPendingRequests(alice)).toHaveLength(0);
  });

  it("接受后双向出现在好友列表", async () => {
    const [pending] = await friends.listPendingRequests(bob);
    await friends.acceptFriendRequest(pending.friendship.id, bob);

    const friendsOfAlice = await friends.listFriends(alice);
    const friendsOfBob = await friends.listFriends(bob);
    expect(friendsOfAlice[0].friend.name).toBe("Bob");
    expect(friendsOfBob[0].friend.name).toBe("Alice");
  });

  it("非被申请方不能接受申请", async () => {
    await friends.createFriendRequest({
      requesterId: alice,
      addresseeId: carol,
    });
    const [pending] = await friends.listPendingRequests(carol);
    // alice 不是 addressee，条件更新不命中
    await friends.acceptFriendRequest(pending.friendship.id, alice);
    const rel = await friends.getFriendship(alice, carol);
    expect(rel?.status).toBe("pending");

    await friends.rejectFriendRequest(pending.friendship.id, carol);
    expect((await friends.getFriendship(alice, carol))?.status).toBe(
      "rejected"
    );
  });

  it("按名字搜索用户并排除自己", async () => {
    const rows = await friends.searchUsers("o", alice);
    expect(rows.map(r => r.name)).toContain("Bob");
    expect(rows.map(r => r.name)).toContain("Carol");
    expect(rows.find(r => r.id === alice)).toBeUndefined();
  });

  it("删除好友关系", async () => {
    await friends.removeFriend(alice, bob);
    expect(await friends.getFriendship(alice, bob)).toBeUndefined();
    expect(await friends.listFriends(alice)).toHaveLength(0);
  });
});

describe("话题邀请", () => {
  it("邀请 → 双方列表可见 → 接受", async () => {
    const topicId = (
      await debate.createTopic({
        title: "邀请场",
        category: "tech",
        authorId: alice,
      })
    ).id;
    await invites.createInvite({ topicId, inviterId: alice, inviteeId: bob });

    const received = await invites.listReceivedInvites(bob);
    expect(received).toHaveLength(1);
    expect(received[0].topic.title).toBe("邀请场");
    expect(received[0].inviter.name).toBe("Alice");

    const sent = await invites.listSentInvites(alice);
    expect(sent).toHaveLength(1);
    expect(sent[0].invitee.name).toBe("Bob");

    const inviteId = received[0].invite.id;
    await invites.acceptInvite(inviteId, bob);
    expect((await invites.getInvite(inviteId, bob))?.status).toBe("accepted");
  });

  it("已接受的邀请不能再次拒绝（条件更新）", async () => {
    const [received] = await invites.listReceivedInvites(bob);
    await invites.rejectInvite(received.invite.id, bob);
    expect((await invites.getInvite(received.invite.id, bob))?.status).toBe(
      "accepted"
    );
  });
});

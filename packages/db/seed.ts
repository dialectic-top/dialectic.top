import { eq } from "drizzle-orm";
import { getDb } from "../api/queries/connection";
import * as schema from "./schema";

const { users, topics, debateArguments, endorsements } = schema;

async function seed() {
  const db = getDb();
  console.log("Seeding database...");

  await db
    .insert(users)
    .values({
      unionId: "seed-dialectic-admin",
      name: "辩证场编辑部",
      role: "user",
    })
    .onConflictDoUpdate({
      target: users.unionId,
      set: { name: "辩证场编辑部" },
    });

  const [seedUser] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.unionId, "seed-dialectic-admin"))
    .limit(1);
  const uid = Number(seedUser.id);

  // A small chorus of seed users so endorsement counts look real.
  const chorusNames = [
    "逍遥游",
    "Sophia",
    "谷子",
    "Maxwell",
    "阿莱夫",
    "井底之蛙",
    "Dynamo",
    "半山",
  ];
  const chorusIds: number[] = [];
  for (let i = 0; i < chorusNames.length; i++) {
    await db
      .insert(users)
      .values({
        unionId: `seed-chorus-${i}`,
        name: chorusNames[i],
        role: "user",
      })
      .onConflictDoUpdate({
        target: users.unionId,
        set: { name: chorusNames[i] },
      });
    const [row] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.unionId, `seed-chorus-${i}`))
      .limit(1);
    chorusIds.push(Number(row.id));
  }

  // Skip if topics already exist.
  const existing = await db.select({ id: topics.id }).from(topics).limit(1);
  if (existing.length > 0) {
    console.log("Topics already exist — skipping seed.");
    process.exit(0);
  }

  const seedTopics = [
    {
      title: "人工智能会取代创造性工作吗？",
      category: "tech",
      context:
        "生成式 AI 已经可以写作、绘画、作曲。争论的焦点不在于它能否模仿创造，而在于「创造」的本质是否可被计算。",
      args: [
        {
          side: "thesis" as const,
          body: "创造的本质是组合与变奏。AI 已经在围棋中走出了人类千年未见的定式（Move 37），这说明机器可以产生真正意义上的「新」。当组合空间被算力穷尽，人类创造力的神秘光环将不复存在。",
          endorsements: 5,
        },
        {
          side: "thesis" as const,
          body: "历史上每一次技术革命都宣称「这次不一样」，但自动织布机没有消灭时装设计师，相机没有消灭画家——它们消灭了旧的岗位，却重新定义了「创造」的含义。",
          endorsements: 2,
        },
        {
          side: "antithesis" as const,
          body: "AI 没有「想要」表达的东西。创造始于内在的冲动与匮乏，而模型只有优化目标。Move 37 令人惊叹，但它不是为了美、愤怒或爱而下的棋。没有动机的产出不是创造，只是生成。",
          endorsements: 4,
        },
        {
          side: "antithesis" as const,
          body: "「取代」是个伪命题：创造性工作的价值有一半在于「是谁做的」。人类会为人类的故事付钱——知道一幅画出自梵高之手，这件事本身就是价值，AI 无法复制传记。",
          endorsements: 3,
        },
        {
          side: "synthesis" as const,
          body: "AI 不会取代创造性工作，但会取代「没有内在驱动的创造性劳动」。合题在于：创造的定义将被倒逼着向「动机与体验」迁移，正如摄影逼绘画走向了印象派。",
          endorsements: 7,
        },
      ],
    },
    {
      title: "躺平是对内卷的反抗，还是对责任的逃避？",
      category: "society",
      context:
        "当努力的边际回报持续递减，「躺平」成为一种广泛姿态。它究竟是一种消极抵抗的政治行为，还是一种个人层面的撤退？",
      args: [
        {
          side: "thesis" as const,
          body: "躺平是用脚投票。当系统的奖励机制失灵，退出博弈本身就是最理性的抗争形式——它让「奋斗叙事」失去了顺从者，迫使规则制定者重新审视分配。",
          endorsements: 6,
        },
        {
          side: "antithesis" as const,
          body: "反抗需要建构替代方案，而躺平只提供缺席。甘地的非暴力不合作之所以是反抗，是因为它组织了新的秩序；躺平没有组织、没有纲领，只是个体化的认命。",
          endorsements: 3,
        },
        {
          side: "synthesis" as const,
          body: "躺平是反抗的「萌芽态」：它完成了否定的第一步（拒绝参与），却停在了那里。它能否成为真正的反抗，取决于第二步——能否在退出之后生长出新的共同体与新的游戏规则。",
          endorsements: 8,
        },
      ],
    },
    {
      title: "中文互联网的表达正在退化吗？",
      category: "art",
      context:
        "缩写、谐音、表情包与「绝绝子」式的高度套路化表达席卷日常语言。这是语言活力的体现，还是思考能力的磨损？",
      args: [
        {
          side: "thesis" as const,
          body: "语言的套路化就是思维的套路化。当「YYDS」可以形容从美食到英雄的一切，词语的区别性消失了，而思想的精细度恰恰寄存于词语的区别之中。",
          endorsements: 4,
        },
        {
          side: "antithesis" as const,
          body: "每个时代都有属于它的俚语。民国人看白话文也觉得「表达退化」，而白话文恰恰解放了表达。梗与缩写是网络时代的民间文学，是压缩率极高的意义载体。",
          endorsements: 3,
        },
        {
          side: "synthesis" as const,
          body: "退化的不是语言而是「语域的萎缩」。梗本身无罪，问题是严肃的、绵长的书面表达正在失去练习场景。解法不是批判梗，而是重建慢表达的空间。",
          endorsements: 5,
        },
      ],
    },
  ];

  for (const st of seedTopics) {
    const [topicRow] = await db
      .insert(topics)
      .values({
        title: st.title,
        category: st.category,
        context: st.context,
        authorId: uid,
      })
      .returning({ id: topics.id });
    const topicId = Number(topicRow.id);

    for (const arg of st.args) {
      const [argRow] = await db
        .insert(debateArguments)
        .values({
          topicId,
          side: arg.side,
          body: arg.body,
          authorId: uid,
        })
        .returning({ id: debateArguments.id });
      const argumentId = Number(argRow.id);
      for (let k = 0; k < Math.min(arg.endorsements, chorusIds.length); k++) {
        await db
          .insert(endorsements)
          .values({ argumentId, userId: chorusIds[k] })
          .onConflictDoNothing();
      }
    }
  }

  console.log("Done.");
  process.exit(0); // close the database connection pool
}

seed();

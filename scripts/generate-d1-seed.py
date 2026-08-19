#!/usr/bin/env python3
"""Generate deploy/d1-init.sql — schema (idempotent) + demo seed data.

Mirrors api/queries/sqlite-ddl.ts and api/seed-demo.ts. Seeding is done at
deploy time via the D1 API / wrangler, so the runtime never has to.
"""
import json, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "deploy" / "d1-init.sql"

DDL = """
CREATE TABLE IF NOT EXISTS users (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	unionId TEXT NOT NULL UNIQUE,
	name TEXT,
	email TEXT,
	avatar TEXT,
	role TEXT NOT NULL DEFAULT 'user',
	createdAt INTEGER NOT NULL,
	updatedAt INTEGER NOT NULL,
	lastSignInAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS topics (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	title TEXT NOT NULL,
	context TEXT,
	category TEXT NOT NULL DEFAULT 'general',
	authorId INTEGER NOT NULL,
	createdAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS debate_arguments (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	topicId INTEGER NOT NULL,
	side TEXT NOT NULL,
	body TEXT NOT NULL,
	authorId INTEGER NOT NULL,
	createdAt INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS endorsements (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	argumentId INTEGER NOT NULL,
	userId INTEGER NOT NULL,
	createdAt INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS endorsements_argument_user ON endorsements(argumentId, userId);
""".strip()

CHORUS = ["逍遥游", "Sophia", "谷子", "Maxwell", "阿莱夫", "井底之蛙", "Dynamo", "半山"]

DEMO_TOPICS = [
    {
        "title": "人工智能会取代创造性工作吗？",
        "category": "tech",
        "context": "生成式 AI 已经可以写作、绘画、作曲。争论的焦点不在于它能否模仿创造，而在于「创造」的本质是否可被计算。",
        "args": [
            {"side": "thesis", "body": "创造的本质是组合与变奏。AI 已经在围棋中走出了人类千年未见的定式（Move 37），这说明机器可以产生真正意义上的「新」。当组合空间被算力穷尽，人类创造力的神秘光环将不复存在。", "seals": 5},
            {"side": "thesis", "body": "历史上每一次技术革命都宣称「这次不一样」，但自动织布机没有消灭时装设计师，相机没有消灭画家——它们消灭了旧的岗位，却重新定义了「创造」的含义。", "seals": 2},
            {"side": "antithesis", "body": "AI 没有「想要」表达的东西。创造始于内在的冲动与匮乏，而模型只有优化目标。Move 37 令人惊叹，但它不是为了美、愤怒或爱而下的棋。没有动机的产出不是创造，只是生成。", "seals": 4},
            {"side": "antithesis", "body": "「取代」是个伪命题：创造性工作的价值有一半在于「是谁做的」。人类会为人类的故事付钱——知道一幅画出自梵高之手，这件事本身就是价值，AI 无法复制传记。", "seals": 3},
            {"side": "synthesis", "body": "AI 不会取代创造性工作，但会取代「没有内在驱动的创造性劳动」。合题在于：创造的定义将被倒逼着向「动机与体验」迁移，正如摄影逼绘画走向了印象派。", "seals": 7},
        ],
    },
    {
        "title": "躺平是对内卷的反抗，还是对责任的逃避？",
        "category": "society",
        "context": "当努力的边际回报持续递减，「躺平」成为一种广泛姿态。它究竟是一种消极抵抗的政治行为，还是一种个人层面的撤退？",
        "args": [
            {"side": "thesis", "body": "躺平是用脚投票。当系统的奖励机制失灵，退出博弈本身就是最理性的抗争形式——它让「奋斗叙事」失去了顺从者，迫使规则制定者重新审视分配。", "seals": 6},
            {"side": "antithesis", "body": "反抗需要建构替代方案，而躺平只提供缺席。甘地的非暴力不合作之所以是反抗，是因为它组织了新的秩序；躺平没有组织、没有纲领，只是个体化的认命。", "seals": 3},
            {"side": "synthesis", "body": "躺平是反抗的「萌芽态」：它完成了否定的第一步（拒绝参与），却停在了那里。它能否成为真正的反抗，取决于第二步——能否在退出之后生长出新的共同体与新的游戏规则。", "seals": 8},
        ],
    },
    {
        "title": "中文互联网的表达正在退化吗？",
        "category": "art",
        "context": "缩写、谐音、表情包与高度套路化的表达席卷日常语言。这是语言活力的体现，还是思考能力的磨损？",
        "args": [
            {"side": "thesis", "body": "语言的套路化就是思维的套路化。当一个词可以形容从美食到英雄的一切，词语的区别性消失了，而思想的精细度恰恰寄存于词语的区别之中。", "seals": 4},
            {"side": "antithesis", "body": "每个时代都有属于它的俚语。民国人看白话文也觉得「表达退化」，而白话文恰恰解放了表达。梗与缩写是网络时代的民间文学，是压缩率极高的意义载体。", "seals": 3},
            {"side": "synthesis", "body": "退化的不是语言而是「语域的萎缩」。梗本身无罪，问题是严肃的、绵长的书面表达正在失去练习场景。解法不是批判梗，而是重建慢表达的空间。", "seals": 5},
        ],
    },
]

BASE_TS = 1755561600000  # 2025-08-19T00:00:00Z, epoch ms (mode: timestamp_ms)

def q(s: str) -> str:
    return "'" + s.replace("'", "''") + "'"

lines = [DDL, ""]
now = BASE_TS

# users: id 1 = editorial admin, ids 2..9 = chorus
lines.append(
    "INSERT INTO users (id, unionId, name, role, createdAt, updatedAt, lastSignInAt) VALUES"
)
users = [("(1, 'seed-dialectic-admin', '辩证场编辑部', 'user'")]
for i, name in enumerate(CHORUS):
    users.append(f"({i + 2}, 'seed-chorus-{i}', {q(name)}, 'user'")
rows = [f"{u}, {now}, {now}, {now})" for u in users]
lines.append(",\n".join(rows) + ";")

arg_id = 0
endorse_rows = []
for t_idx, topic in enumerate(DEMO_TOPICS):
    topic_id = t_idx + 1
    ts = now - (len(DEMO_TOPICS) - t_idx) * 86400000
    lines.append(
        f"INSERT INTO topics (id, title, context, category, authorId, createdAt) VALUES "
        f"({topic_id}, {q(topic['title'])}, {q(topic['context'])}, {q(topic['category'])}, 1, {ts});"
    )
    for a_idx, arg in enumerate(topic["args"]):
        arg_id += 1
        a_ts = ts + (a_idx + 1) * 3600000
        lines.append(
            f"INSERT INTO debate_arguments (id, topicId, side, body, authorId, createdAt) VALUES "
            f"({arg_id}, {topic_id}, {q(arg['side'])}, {q(arg['body'])}, 1, {a_ts});"
        )
        for k in range(min(arg["seals"], len(CHORUS))):
            endorse_rows.append((arg_id, k + 2, a_ts + (k + 1) * 600000))

lines.append("INSERT INTO endorsements (argumentId, userId, createdAt) VALUES")
lines.append(",\n".join(f"({a}, {u}, {t})" for a, u, t in endorse_rows) + ";")

OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
print(f"wrote {OUT} ({OUT.stat().st_size} bytes, {len(endorse_rows)} endorsements)")

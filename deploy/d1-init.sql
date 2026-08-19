CREATE TABLE IF NOT EXISTS users (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	unionId TEXT NOT NULL UNIQUE,
	name TEXT,
	email TEXT,
	avatar TEXT,
	passwordHash TEXT,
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

INSERT INTO users (id, unionId, name, role, createdAt, updatedAt, lastSignInAt) VALUES
(1, 'seed-dialectic-admin', '辩证场编辑部', 'user', 1755561600000, 1755561600000, 1755561600000),
(2, 'seed-chorus-0', '逍遥游', 'user', 1755561600000, 1755561600000, 1755561600000),
(3, 'seed-chorus-1', 'Sophia', 'user', 1755561600000, 1755561600000, 1755561600000),
(4, 'seed-chorus-2', '谷子', 'user', 1755561600000, 1755561600000, 1755561600000),
(5, 'seed-chorus-3', 'Maxwell', 'user', 1755561600000, 1755561600000, 1755561600000),
(6, 'seed-chorus-4', '阿莱夫', 'user', 1755561600000, 1755561600000, 1755561600000),
(7, 'seed-chorus-5', '井底之蛙', 'user', 1755561600000, 1755561600000, 1755561600000),
(8, 'seed-chorus-6', 'Dynamo', 'user', 1755561600000, 1755561600000, 1755561600000),
(9, 'seed-chorus-7', '半山', 'user', 1755561600000, 1755561600000, 1755561600000);
INSERT INTO topics (id, title, context, category, authorId, createdAt) VALUES (1, '人工智能会取代创造性工作吗？', '生成式 AI 已经可以写作、绘画、作曲。争论的焦点不在于它能否模仿创造，而在于「创造」的本质是否可被计算。', 'tech', 1, 1755302400000);
INSERT INTO debate_arguments (id, topicId, side, body, authorId, createdAt) VALUES (1, 1, 'thesis', '创造的本质是组合与变奏。AI 已经在围棋中走出了人类千年未见的定式（Move 37），这说明机器可以产生真正意义上的「新」。当组合空间被算力穷尽，人类创造力的神秘光环将不复存在。', 1, 1755306000000);
INSERT INTO debate_arguments (id, topicId, side, body, authorId, createdAt) VALUES (2, 1, 'thesis', '历史上每一次技术革命都宣称「这次不一样」，但自动织布机没有消灭时装设计师，相机没有消灭画家——它们消灭了旧的岗位，却重新定义了「创造」的含义。', 1, 1755309600000);
INSERT INTO debate_arguments (id, topicId, side, body, authorId, createdAt) VALUES (3, 1, 'antithesis', 'AI 没有「想要」表达的东西。创造始于内在的冲动与匮乏，而模型只有优化目标。Move 37 令人惊叹，但它不是为了美、愤怒或爱而下的棋。没有动机的产出不是创造，只是生成。', 1, 1755313200000);
INSERT INTO debate_arguments (id, topicId, side, body, authorId, createdAt) VALUES (4, 1, 'antithesis', '「取代」是个伪命题：创造性工作的价值有一半在于「是谁做的」。人类会为人类的故事付钱——知道一幅画出自梵高之手，这件事本身就是价值，AI 无法复制传记。', 1, 1755316800000);
INSERT INTO debate_arguments (id, topicId, side, body, authorId, createdAt) VALUES (5, 1, 'synthesis', 'AI 不会取代创造性工作，但会取代「没有内在驱动的创造性劳动」。合题在于：创造的定义将被倒逼着向「动机与体验」迁移，正如摄影逼绘画走向了印象派。', 1, 1755320400000);
INSERT INTO topics (id, title, context, category, authorId, createdAt) VALUES (2, '躺平是对内卷的反抗，还是对责任的逃避？', '当努力的边际回报持续递减，「躺平」成为一种广泛姿态。它究竟是一种消极抵抗的政治行为，还是一种个人层面的撤退？', 'society', 1, 1755388800000);
INSERT INTO debate_arguments (id, topicId, side, body, authorId, createdAt) VALUES (6, 2, 'thesis', '躺平是用脚投票。当系统的奖励机制失灵，退出博弈本身就是最理性的抗争形式——它让「奋斗叙事」失去了顺从者，迫使规则制定者重新审视分配。', 1, 1755392400000);
INSERT INTO debate_arguments (id, topicId, side, body, authorId, createdAt) VALUES (7, 2, 'antithesis', '反抗需要建构替代方案，而躺平只提供缺席。甘地的非暴力不合作之所以是反抗，是因为它组织了新的秩序；躺平没有组织、没有纲领，只是个体化的认命。', 1, 1755396000000);
INSERT INTO debate_arguments (id, topicId, side, body, authorId, createdAt) VALUES (8, 2, 'synthesis', '躺平是反抗的「萌芽态」：它完成了否定的第一步（拒绝参与），却停在了那里。它能否成为真正的反抗，取决于第二步——能否在退出之后生长出新的共同体与新的游戏规则。', 1, 1755399600000);
INSERT INTO topics (id, title, context, category, authorId, createdAt) VALUES (3, '中文互联网的表达正在退化吗？', '缩写、谐音、表情包与高度套路化的表达席卷日常语言。这是语言活力的体现，还是思考能力的磨损？', 'art', 1, 1755475200000);
INSERT INTO debate_arguments (id, topicId, side, body, authorId, createdAt) VALUES (9, 3, 'thesis', '语言的套路化就是思维的套路化。当一个词可以形容从美食到英雄的一切，词语的区别性消失了，而思想的精细度恰恰寄存于词语的区别之中。', 1, 1755478800000);
INSERT INTO debate_arguments (id, topicId, side, body, authorId, createdAt) VALUES (10, 3, 'antithesis', '每个时代都有属于它的俚语。民国人看白话文也觉得「表达退化」，而白话文恰恰解放了表达。梗与缩写是网络时代的民间文学，是压缩率极高的意义载体。', 1, 1755482400000);
INSERT INTO debate_arguments (id, topicId, side, body, authorId, createdAt) VALUES (11, 3, 'synthesis', '退化的不是语言而是「语域的萎缩」。梗本身无罪，问题是严肃的、绵长的书面表达正在失去练习场景。解法不是批判梗，而是重建慢表达的空间。', 1, 1755486000000);
INSERT INTO endorsements (argumentId, userId, createdAt) VALUES
(1, 2, 1755306600000),
(1, 3, 1755307200000),
(1, 4, 1755307800000),
(1, 5, 1755308400000),
(1, 6, 1755309000000),
(2, 2, 1755310200000),
(2, 3, 1755310800000),
(3, 2, 1755313800000),
(3, 3, 1755314400000),
(3, 4, 1755315000000),
(3, 5, 1755315600000),
(4, 2, 1755317400000),
(4, 3, 1755318000000),
(4, 4, 1755318600000),
(5, 2, 1755321000000),
(5, 3, 1755321600000),
(5, 4, 1755322200000),
(5, 5, 1755322800000),
(5, 6, 1755323400000),
(5, 7, 1755324000000),
(5, 8, 1755324600000),
(6, 2, 1755393000000),
(6, 3, 1755393600000),
(6, 4, 1755394200000),
(6, 5, 1755394800000),
(6, 6, 1755395400000),
(6, 7, 1755396000000),
(7, 2, 1755396600000),
(7, 3, 1755397200000),
(7, 4, 1755397800000),
(8, 2, 1755400200000),
(8, 3, 1755400800000),
(8, 4, 1755401400000),
(8, 5, 1755402000000),
(8, 6, 1755402600000),
(8, 7, 1755403200000),
(8, 8, 1755403800000),
(8, 9, 1755404400000),
(9, 2, 1755479400000),
(9, 3, 1755480000000),
(9, 4, 1755480600000),
(9, 5, 1755481200000),
(10, 2, 1755483000000),
(10, 3, 1755483600000),
(10, 4, 1755484200000),
(11, 2, 1755486600000),
(11, 3, 1755487200000),
(11, 4, 1755487800000),
(11, 5, 1755488400000),
(11, 6, 1755489000000);

/**
 * Agent 发言提示词管线 —— 正式派遣（agent.speak）与调教台试跑
 * （agent.preview）共用同一份真源，保证「调出来的就是上场后的表现」。
 */

const sideMap: Record<string, string> = {
  thesis: "正方（正题）",
  antithesis: "反方（反题）",
  synthesis: "合题（综合）",
};

export function buildAgentPrompt(
  agent: {
    name: string;
    persona?: string | null;
    systemPrompt?: string | null;
  },
  topic: { title: string; context?: string | null },
  side: string,
  extraContext?: string
): string {
  const parts: string[] = [];

  // 基础人格
  if (agent.systemPrompt) {
    parts.push(agent.systemPrompt);
  } else if (agent.persona) {
    parts.push(`你是${agent.name}，${agent.persona}`);
  } else {
    parts.push(`你是${agent.name}，一位善于辩证思考的AI公民。`);
  }

  // 话题背景
  parts.push(`\n当前话题：${topic.title}`);
  if (topic.context) {
    parts.push(`背景：${topic.context}`);
  }

  // 立场要求
  parts.push(`\n你的立场：${sideMap[side] ?? side}`);
  parts.push(
    `请从${sideMap[side] ?? side}角度发表一段有力的论证，约200-500字。`
  );

  // 额外上下文
  if (extraContext) {
    parts.push(`\n补充信息：${extraContext}`);
  }

  return parts.join("\n");
}

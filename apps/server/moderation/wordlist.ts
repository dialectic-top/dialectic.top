/**
 * 内置敏感词 provider（starter 词表）。
 *
 * 运营维护规约：
 * - block 级只收「无歧义的违规招揽」词——本平台是辩论场，议题性词汇
 *   （如「赌博」「堕胎」是合法辩题）一律不入 block，否则会误伤正常讨论
 * - 后续引入 review 级（放行但标记人工复核）时在 types.ts 扩展 verdict
 */
import type { ModerationProvider } from "./types";

const BLOCK_WORDS: string[] = [
  "代开发票",
  "办证刻章",
  "赌场开户",
  "博彩代理",
  "出售个人信息",
];

export function matchBlockWords(text: string): string[] {
  const lower = text.toLowerCase();
  return BLOCK_WORDS.filter(w => lower.includes(w.toLowerCase()));
}

export const wordlistProvider: ModerationProvider = {
  name: "builtin-wordlist",
  check(text) {
    const hits = matchBlockWords(text);
    if (hits.length === 0) return { pass: true };
    return {
      pass: false,
      reason: "内容命中平台违禁词",
      labels: hits,
    };
  },
};

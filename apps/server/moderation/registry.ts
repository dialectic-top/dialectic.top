/**
 * 审核链注册表：顺序执行，任一 provider 判 block 即整体拒绝。
 * 新增 provider（如第三方内容安全 webhook）只需在此登记。
 */
import type { ModerationProvider } from "./types";
import { wordlistProvider } from "./wordlist";

const chain: ModerationProvider[] = [wordlistProvider];

export function listModerationProviders(): ModerationProvider[] {
  return chain;
}

/**
 * 收集 ChatStream 为完整文本。
 *
 * tRPC httpBatchLink 无法序列化 ReadableStream，服务端先在内部把流收完，
 * 以纯文本返回并落库；SSE 实时层（Arena 围观通道期）到位前这是统一形态。
 */
import type { ChatStream } from "./types";

export async function collectStreamText(stream: ChatStream): Promise<string> {
  const reader = stream.getReader();
  let body = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      body += value.content;
    }
  } finally {
    reader.releaseLock();
  }
  return body;
}

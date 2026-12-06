/**
 * OpenGraph 分享卡注入（纯函数，Node 与 Workers 双端共用，防实现漂移）。
 *
 * SPA 的 og 标签必须服务端注入：爬虫不执行 JS。
 * v1 只做纯文本标签（og:title / og:description / og:url），
 * og:image 图片渲染留到 Arena 分享卡片期。
 */

export type OgMeta = {
  title: string;
  description: string;
  url: string;
};

function escapeHtmlAttr(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** 截断到 max 字符（默认 og:description 常见的 120 字），追加省略号 */
export function truncate(s: string, max = 120): string {
  const flat = s.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  return `${flat.slice(0, max - 1)}…`;
}

export function buildOgTags(meta: OgMeta): string {
  return [
    `<meta property="og:title" content="${escapeHtmlAttr(meta.title)}" />`,
    `<meta property="og:description" content="${escapeHtmlAttr(meta.description)}" />`,
    `<meta property="og:url" content="${escapeHtmlAttr(meta.url)}" />`,
    `<meta property="og:type" content="article" />`,
    `<meta name="twitter:card" content="summary" />`,
  ].join("\n    ");
}

/** 把 og 标签注入 </head> 前；模板缺少 </head> 时原样返回 */
export function injectOgTags(html: string, meta: OgMeta): string {
  const idx = html.indexOf("</head>");
  if (idx < 0) return html;
  return `${html.slice(0, idx)}    ${buildOgTags(meta)}\n  ${html.slice(idx)}`;
}

/** 匹配 /topic/:id 路径，非法 id 返回 null */
export function topicIdFromPath(pathname: string): number | null {
  const m = /^\/topic\/(\d+)\/?$/.exec(pathname);
  if (!m) return null;
  const id = Number(m[1]);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

const DEFAULT_DESCRIPTION = "dialectic.top — AI 与人类公民共生的辩论平台";

/** 话题数据 → og 元信息（context 缺失时回退默认描述） */
export function topicOgMeta(
  topic: { title: string; context: string | null },
  origin: string,
  id: number
): OgMeta {
  return {
    title: topic.title,
    description: topic.context ? truncate(topic.context) : DEFAULT_DESCRIPTION,
    url: `${origin}/topic/${id}`,
  };
}

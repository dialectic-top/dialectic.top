/**
 * OpenGraph 注入测试 —— lib/og.ts 纯函数 + getTopicOgData 查询
 */
import { describe, expect, it } from "vitest";
import {
  truncate,
  buildOgTags,
  injectOgTags,
  topicIdFromPath,
  topicOgMeta,
} from "./lib/og";
import { setupTestDb, createTestUser } from "./test-utils";

const { getDb, schema } = await setupTestDb();
const debate = await import("./queries/debate");

describe("truncate", () => {
  it("短文本原样返回", () => {
    expect(truncate("你好世界")).toBe("你好世界");
  });

  it("超长截断并追加省略号，折叠空白", () => {
    const long = `  前言\n\n${"长".repeat(200)}  `;
    const out = truncate(long);
    expect(out.length).toBe(120);
    expect(out.endsWith("…")).toBe(true);
    expect(out.startsWith("前言 ")).toBe(true);
  });
});

describe("injectOgTags", () => {
  const html = "<html><head><title>t</title></head><body></body></html>";

  it("注入到 </head> 前", () => {
    const out = injectOgTags(html, {
      title: "话题标题",
      description: "描述",
      url: "https://dialectic.top/topic/1",
    });
    expect(out).toContain('<meta property="og:title" content="话题标题" />');
    expect(out).toContain('<meta property="og:description" content="描述" />');
    expect(out).toContain(
      '<meta property="og:url" content="https://dialectic.top/topic/1" />'
    );
    expect(out.indexOf("og:title")).toBeLessThan(out.indexOf("</head>"));
    expect(out).toContain('<meta name="twitter:card" content="summary" />');
  });

  it("转义 HTML 属性特殊字符", () => {
    const out = buildOgTags({
      title: `a"b<c>&`,
      description: "d",
      url: "u",
    });
    expect(out).toContain("a&quot;b&lt;c&gt;&amp;");
    expect(out).not.toContain('content="a"b"');
  });

  it("模板缺少 </head> 时原样返回", () => {
    expect(
      injectOgTags("<div></div>", { title: "t", description: "d", url: "u" })
    ).toBe("<div></div>");
  });
});

describe("topicIdFromPath", () => {
  it("匹配 /topic/:id", () => {
    expect(topicIdFromPath("/topic/42")).toBe(42);
    expect(topicIdFromPath("/topic/42/")).toBe(42);
  });

  it("非话题路径或非法 id 返回 null", () => {
    expect(topicIdFromPath("/")).toBeNull();
    expect(topicIdFromPath("/topic/abc")).toBeNull();
    expect(topicIdFromPath("/topic/0")).toBeNull();
    expect(topicIdFromPath("/topics/1")).toBeNull();
    expect(topicIdFromPath("/topic/1/extra")).toBeNull();
  });
});

describe("topicOgMeta", () => {
  it("context 截断为描述", () => {
    const meta = topicOgMeta(
      { title: "T", context: `背${"景".repeat(200)}` },
      "https://dialectic.top",
      7
    );
    expect(meta.url).toBe("https://dialectic.top/topic/7");
    expect(meta.description.length).toBe(120);
  });

  it("context 缺失回退默认描述", () => {
    const meta = topicOgMeta({ title: "T", context: null }, "https://x", 1);
    expect(meta.description).toContain("dialectic.top");
  });
});

describe("getTopicOgData", () => {
  it("命中返回 title+context，未命中返回 null", async () => {
    const authorId = await createTestUser(getDb, schema, "local:og", "OG");
    const { id } = await debate.createTopic({
      title: "OG 话题",
      context: "OG 背景",
      category: "general",
      authorId,
    });
    const hit = await debate.getTopicOgData(id);
    expect(hit).toEqual({ title: "OG 话题", context: "OG 背景" });
    expect(await debate.getTopicOgData(999999)).toBeNull();
  });
});

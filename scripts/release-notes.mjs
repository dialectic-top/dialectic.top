/**
 * 生成 GitHub Release 说明（release-notes.md）：
 * - changelog：两个 tag 之间的 commit 清单
 * - 迁移 diff：本版本新增的迁移 SQL 全文 + 人工注意项（如枚举变更）
 *
 * 用法：node scripts/release-notes.mjs <tag>
 * 需要完整 git 历史（CI 中 actions/checkout 配 fetch-depth: 0）。
 */
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const tag = process.argv[2];
if (!tag) {
  console.error("usage: node scripts/release-notes.mjs <tag>");
  process.exit(1);
}

const git = cmd => execSync(cmd, { encoding: "utf8" }).trim();

let prev = "";
try {
  prev = git("git describe --tags --abbrev=0 HEAD^");
} catch {
  // 首个 tag：无上一版本可比较
}

const range = prev ? `${prev}..HEAD` : "HEAD";
const log = git(`git log --pretty=format:"- %s (%h)" ${range}`) || "- 初始发布";

const migrationFiles = prev
  ? git(
      `git diff --name-only --diff-filter=A ${range} -- packages/db/migrations`
    )
      .split("\n")
      .filter(f => f.endsWith(".sql"))
  : [];

let migrationSection;
if (!prev) {
  migrationSection =
    "首个 tag：全新部署由启动引导自动应用全部迁移，无需关注本节。";
} else if (migrationFiles.length === 0) {
  migrationSection = "本版本无数据库迁移，升级零 schema 变更。";
} else {
  const blocks = migrationFiles.map(f => {
    const sqlText = readFileSync(f, "utf8").trim();
    const notes = [];
    if (/ALTER\s+TYPE/i.test(sqlText)) {
      notes.push(
        "⚠️ 含枚举变更：对已有数据的生产库不要用 `drizzle-kit push`，以迁移 SQL 为准（项目惯例，见 AGENTS.md）。"
      );
    }
    return `<details><summary>${f}</summary>\n\n\`\`\`sql\n${sqlText}\n\`\`\`\n\n${notes.join("\n")}\n</details>`;
  });
  migrationSection = `升级到本版本将依次应用 ${migrationFiles.length} 个迁移（容器启动时自动执行，幂等，无需手工操作）：\n\n${blocks.join("\n\n")}`;
}

const repo = process.env.GITHUB_REPOSITORY ?? "<owner>/<repo>";

const md = `# ${tag}

## 自托管（Docker Compose）

镜像：\`ghcr.io/${repo}:${tag}\`（同内容另有 \`:latest\`）。

\`\`\`bash
# 下载本 Release 附件中的 compose.release.yaml 与 .env.example
cp .env.example .env   # 填 APP_ID / APP_SECRET / POSTGRES_PASSWORD
docker compose -f compose.release.yaml pull
docker compose -f compose.release.yaml up -d
\`\`\`

镜像内迁移随启动自动应用（幂等）；从旧版本升级只需拉新镜像重启。

## 变更清单（${prev ? `${prev} → ${tag}` : tag}）

${log}

## 数据库迁移

${migrationSection}
`;

writeFileSync("release-notes.md", md);
console.log(
  `release-notes.md written (${prev || "first tag"} → ${tag}, ${migrationFiles.length} new migrations)`
);

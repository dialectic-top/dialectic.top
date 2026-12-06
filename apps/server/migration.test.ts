/**
 * 存量数据迁移测试 —— 手工应用 0000（旧 schema：bool_text 枚举、serial 主键、
 * 无外键），灌入旧格式数据，再应用 0001，验证：
 * - bool_text 枚举列正确转换为 boolean 且值保留
 * - serial 主键 widen 为 bigint 且序列自增不中断
 * - 外键约束已建立
 *
 * 直接执行迁移文件原文（按 --> statement-breakpoint 切分），
 * 可以拦住「enum→boolean 缺 USING」「SET DATA TYPE bigserial」这类
 * drizzle-kit 生成但 PG 无法执行的 SQL。
 */
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";

const MIGRATIONS_DIR = path.resolve(
  import.meta.dirname,
  "../../packages/db/migrations"
);

function statementsOf(file: string): string[] {
  return readFileSync(path.join(MIGRATIONS_DIR, file), "utf8")
    .split("--> statement-breakpoint")
    .map(s => s.trim())
    .filter(Boolean);
}

describe("0001 迁移（旧库 → 新 schema）", () => {
  it("转换存量数据并建立外键", async () => {
    const pg = new PGlite(
      mkdtempSync(path.join(tmpdir(), "dialectic-migration-"))
    );
    try {
      // 1. 应用 0000 旧 schema
      for (const stmt of statementsOf("0000_numerous_plazm.sql")) {
        await pg.exec(stmt);
      }

      // 2. 灌入旧格式数据
      await pg.exec(`
        INSERT INTO users ("unionId", name) VALUES ('local:old', '旧用户');
        INSERT INTO ai_configs ("userId", provider, "encryptedApiKey", model, "isDefault")
          VALUES (1, 'deepseek', 'enc', 'deepseek-chat', 'true');
        INSERT INTO agents ("ownerId", name, "modelProvider", model, "isUndercover", "isActive")
          VALUES (1, '旧 Agent', 'deepseek', 'deepseek-chat', 'false', 'true');
        INSERT INTO topics (title, category, "authorId") VALUES ('旧话题', 'general', 1);
        INSERT INTO debate_arguments ("topicId", side, body, "authorId", "isAgent")
          VALUES (1, 'thesis', '旧论证', 1, 'false');
      `);

      // 3. 应用 0001 迁移
      const file0001 = readdirSync(MIGRATIONS_DIR)
        .filter(f => f.startsWith("0001") && f.endsWith(".sql"))
        .sort()[0];
      for (const stmt of statementsOf(file0001)) {
        await pg.exec(stmt);
      }

      // 4. 列类型已变为 boolean / bigint
      const cols = await pg.query<{
        table_name: string;
        column_name: string;
        data_type: string;
      }>(`
        SELECT table_name, column_name, data_type
        FROM information_schema.columns
        WHERE (table_name = 'ai_configs' AND column_name = 'isDefault')
           OR (table_name = 'agents' AND column_name IN ('isUndercover', 'isActive'))
           OR (table_name = 'debate_arguments' AND column_name = 'isAgent')
           OR (table_name = 'agent_assignments' AND column_name = 'isActive')
           OR (table_name = 'users' AND column_name = 'id')
        ORDER BY table_name, column_name
      `);
      for (const col of cols.rows) {
        expect(col.data_type, `${col.table_name}.${col.column_name}`).toMatch(
          /^(boolean|bigint)$/
        );
      }

      // 5. 存量布尔值转换正确
      const cfg = await pg.query<{ isDefault: boolean }>(
        'SELECT "isDefault" FROM ai_configs'
      );
      expect(cfg.rows[0].isDefault).toBe(true);
      const agent = await pg.query<{
        isUndercover: boolean;
        isActive: boolean;
      }>('SELECT "isUndercover", "isActive" FROM agents');
      expect(agent.rows[0]).toEqual({ isUndercover: false, isActive: true });

      // 6. bool_text 枚举已删除
      const enums = await pg.query<{ typname: string }>(
        "SELECT typname FROM pg_type WHERE typname = 'bool_text'"
      );
      expect(enums.rows).toHaveLength(0);

      // 7. 序列未中断：新插入能拿到递增 id
      const inserted = await pg.query<{ id: number }>(
        "INSERT INTO users (\"unionId\") VALUES ('local:new') RETURNING id"
      );
      expect(Number(inserted.rows[0].id)).toBeGreaterThan(1);

      // 8. 外键已生效
      await expect(
        pg.exec(
          "INSERT INTO credit_transactions (\"userId\", amount, reason) VALUES (999999, 1, 'orphan')"
        )
      ).rejects.toThrow(/foreign key|violates/i);
    } finally {
      await pg.close();
    }
  });
});

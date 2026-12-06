/**
 * 演示库重置：esbuild 打包 apps/server/seed-cli.ts 为单文件后以 node 执行。
 *
 * 用法：DATABASE_URL=postgres://... node scripts/reset-demo-db.mjs
 * （未设 DATABASE_URL 时落本地 PGlite，与 pnpm dev 同库）
 */
import { buildSync } from "esbuild";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";
import fs from "node:fs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outfile = path.join(root, "dist", "seed-cli.mjs");

// PGlite 的 WASM 资源按 bundle 所在目录相对加载——bundle 落 dist/，
// 与 dist/boot.js 同款处理：确保三个资源文件在旁（CI 走 DATABASE_URL
// 时用不到，本地 PGlite 模式必需）。
const require = createRequire(path.join(root, "apps/server/package.json"));
const pgliteDist = path.dirname(require.resolve("@electric-sql/pglite"));
for (const file of ["pglite.wasm", "pglite.data", "initdb.wasm"]) {
  const src = path.join(pgliteDist, file);
  const dst = path.join(root, "dist", file);
  if (!fs.existsSync(dst) && fs.existsSync(src)) fs.copyFileSync(src, dst);
}

buildSync({
  entryPoints: [path.join(root, "apps/server/seed-cli.ts")],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  banner: {
    js: "import { createRequire } from 'module';const require = createRequire(import.meta.url);",
  },
  logLevel: "warning",
});

const r = spawnSync(process.execPath, [outfile], {
  stdio: "inherit",
  env: process.env,
});
process.exit(r.status ?? 1);

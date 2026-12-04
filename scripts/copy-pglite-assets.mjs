/**
 * PGlite 的 WASM 引擎资源（pglite.wasm / pglite.data）无法被 esbuild 内联，
 * 运行时在 dist/ 旁按相对路径加载。构建后拷贝过去。
 * 仅 Node 本地 fallback 需要；Workers 包经 connection-worker 重定向，不含 PGlite。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pgliteDist = path.join(
  root,
  "node_modules/@electric-sql/pglite/dist",
);
const outDir = path.join(root, "dist");

for (const file of ["pglite.wasm", "pglite.data", "initdb.wasm"]) {
  const src = path.join(pgliteDist, file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(outDir, file));
    console.log(`copied ${file} -> dist/`);
  } else {
    console.warn(`WARN: ${src} not found, PGlite fallback will not run`);
  }
}

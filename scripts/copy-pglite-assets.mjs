/**
 * PGlite 的 WASM 引擎资源（pglite.wasm / pglite.data）无法被 esbuild 内联，
 * 运行时在 dist/ 旁按相对路径加载。构建后拷贝过去。
 * 仅 Node 本地 fallback 需要；Workers 包经 connection-worker 重定向，不含 PGlite。
 * @electric-sql/pglite 是 @dialectic/server 的依赖，经 apps/server 解析。
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(root, "apps/server/package.json"));
// 主入口位于 dist/index.cjs，取其所在目录即为 dist 资源目录
// （package.json 不在该包的 exports 映射中，不能直接 resolve）。
const pgliteDist = path.dirname(require.resolve("@electric-sql/pglite"));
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

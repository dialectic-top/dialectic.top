import devServer from "@hono/vite-dev-server";
import path from "path";
const __dirname = import.meta.dirname;
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { inspectAttr } from "kimi-plugin-inspect-react";

// https://vite.dev/config/
// vite root 为 apps/web，但 dev/build 从仓库根执行（pnpm dev / pnpm build），
// 因此 envDir 与产物 outDir 均显式指向根目录。
export default defineConfig({
  plugins: [
    devServer({
      entry: path.resolve(__dirname, "../server/boot.ts"),
      exclude: [/^\/(?!api\/).*$/],
    }),
    inspectAttr(),
    react(),
  ],
  server: {
    port: 3000,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  envDir: path.resolve(__dirname, "../.."),
  build: {
    outDir: path.resolve(__dirname, "../../dist/public"),
    emptyOutDir: true,
  },
});

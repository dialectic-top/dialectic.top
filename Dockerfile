# dialectic.top — all-in-one image
# dist/boot.js 是 esbuild 全量打包产物，运行时不依赖 node_modules；
# 仅在未配置 DATABASE_URL 时才会加载 PGlite（compose 部署恒走 postgres.js）。

FROM docker.m.daocloud.io/library/node:24-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY apps/server/package.json apps/server/
COPY packages/contracts/package.json packages/contracts/
COPY packages/db/package.json packages/db/
COPY packages/ai/package.json packages/ai/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM docker.m.daocloud.io/library/node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/dist ./dist
COPY --from=build /app/packages/db/migrations ./db/migrations
EXPOSE 3000
# 首次启动自动执行迁移与演示种子（幂等）
CMD ["node", "dist/boot.js"]

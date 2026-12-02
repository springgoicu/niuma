# 魔搭 Docker 创空间镜像。
#
# 两阶段：builder 里装依赖 + 跑 next build，runtime 只带 standalone 产物与游戏服的
# esbuild 单文件包，最终镜像不含 TypeScript 编译器。
#
# 平台约束（modelscope.cn/docs/studios/docker）：
#   - 对外只能监听 0.0.0.0:7860，8080 被平台占用；
#   - /mnt/workspace 是唯一跨重启保留的目录，且构建期不可用；
#   - 禁止使用 Authorization / X-modelscope-* / X-studio-* 这几个请求头。

# ---------- builder ----------
FROM node:22-alpine AS builder
WORKDIR /build

# 只先拷清单，让 npm ci 这一层能被 Docker 缓存住：
# 改业务代码不需要重装依赖，反复 push 调试时能省掉几分钟。
COPY package.json package-lock.json ./
COPY apps/web/package.json ./apps/web/package.json
COPY apps/game-server/package.json ./apps/game-server/package.json
COPY packages/shared-types/package.json ./packages/shared-types/package.json
COPY packages/pixel-assets/package.json ./packages/pixel-assets/package.json

# 图集是程序化生成的（零原生依赖），必须在构建期跑一次：
# sprites 与 brand 都在 .gitignore 里，仓库里没有这些 PNG。
RUN npm ci --ignore-scripts

COPY tsconfig.base.json ./
COPY packages ./packages
COPY apps/web ./apps/web
COPY apps/game-server ./apps/game-server

RUN npm run generate --workspace=packages/pixel-assets \
 && NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_BUILD_ID="${BUILD_ID:-studio}" \
    npm run build --workspace=apps/web

# 游戏服打成单文件 ESM：运行镜像不需要 tsx / typescript / 源码
RUN npx esbuild apps/game-server/src/index.ts \
      --bundle --platform=node --format=esm \
      --external:uWebSockets.js \
      --banner:js="import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);" \
      --outfile=/build/dist/server.mjs

# ---------- runtime ----------
FROM node:22-alpine AS runtime

ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    GAME_SERVER_PORT=3001 \
    GAME_SERVER_HOST=127.0.0.1 \
    WEB_INTERNAL_PORT=3002 \
    GAME_STATE_PATH=/mnt/workspace/world-state.json

WORKDIR /app
RUN mkdir -p /mnt/workspace

# standalone 产物：内含 server.js 与被 trace 到的 node_modules 子集
COPY --from=builder /build/apps/web/.next/standalone ./
# standalone 不会自动带上 public 与 .next/static，必须手动补
COPY --from=builder /build/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder /build/apps/web/public ./apps/web/public
COPY --from=builder /build/dist/server.mjs ./server/index.mjs
COPY deploy/modelscope/gateway.mjs /app/gateway.mjs
COPY deploy/modelscope/entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh

EXPOSE 7860

# alpine 的 /bin/sh 自带 exec，信号能传到 node；
# 平台发 SIGTERM 时 trap 会把两个子进程一起收掉。
ENTRYPOINT ["/bin/sh", "/app/entrypoint.sh"]

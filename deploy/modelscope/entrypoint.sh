#!/bin/sh
# 魔搭 Docker 创空间入口。
#
# 一个容器里跑三个进程：
#   1. game-server（Node + ws，权威世界，20Hz）
#   2. Next.js standalone（App Router 壳 + Pixi 客户端）
#   3. gateway（单端口 7860 分发：/ws 与 /health 走游戏服，其余走 Web）
#
# 平台约定：容器内服务必须监听 0.0.0.0:7860，8080 被平台占用；
# 只有 /mnt/workspace 跨重启保留，且构建期不可用。
set -e

APP_DIR=/app
STATE_DIR=/mnt/workspace
mkdir -p "$STATE_DIR"

export NODE_ENV=production
export NEXT_TELEMETRY_DISABLED=1

# 园区共享运行态落点。目录不存在时服务端会跳过落盘，显式给路径更利于排障。
export GAME_STATE_PATH="${GAME_STATE_PATH:-$STATE_DIR/world-state.json}"

# 园区身份：单园区形态，/health 原样下发供前端选园页核对。
export GAME_PARK_ID="${GAME_PARK_ID:-main}"
export GAME_PARK_NAME="${GAME_PARK_NAME:-主园区}"

# WS 握手 Origin 白名单。
#
# 创空间的访问域名由平台分配，部署前未知：独立域名是 <owner>-<repo>.ms.show，
# 嵌入页同源，AI Studio 预览是 ais-*.run.app。这里用通配把这三族一次覆盖。
# 注意：不设这个变量时，createOriginGuard 会回落到 bangying.top 主站白名单，
# 线上真实域名的握手会被当成 CSWSH 直接 403 —— 这是首次部署踩到的坑。
export GAME_ALLOWED_ORIGINS="${GAME_ALLOWED_ORIGINS:-https://*.ms.show,https://*.modelscope.cn,https://*.modelscope.ai,https://*.run.app,https://modelscope.cn,https://modelscope.ai}"

# 免费规格是 2 核；默认 60 人容量按 3Mbps 标定，这里按实测带宽放宽到 100 人上限，
# 实际容量仍由 AIMD 按出口水位自己收敛（见 README「准入与排队」）。
export GAME_MAX_ONLINE="${GAME_MAX_ONLINE:-100}"
export GAME_MAX_EGRESS_KBPS="${GAME_MAX_EGRESS_KBPS:-530}"

echo "[boot] game-server -> 127.0.0.1:3001"
GAME_SERVER_HOST=127.0.0.1 GAME_SERVER_PORT=3001 \
  node "$APP_DIR/server/index.mjs" &
GAME_PID=$!

# standalone 保留了 monorepo 的目录层级：next.config.ts 里 turbopack.root 指向仓库根，
# 因此产物落在 apps/web/server.js，不是 web/server.js。
echo "[boot] next -> 127.0.0.1:3002"
(cd "$APP_DIR/apps/web" && PORT=3002 HOSTNAME=127.0.0.1 node server.js) &
WEB_PID=$!

# 两个进程任一挂掉都要让容器退出交给平台重启，否则网关会一直 503。
trap 'kill $GAME_PID $WEB_PID 2>/dev/null || true; exit 0' INT TERM

# 网关必须最后起：它一 listen 平台就开始判活，此时上游还没 ready 会返回 503。
sleep 1
echo "[boot] gateway -> 0.0.0.0:7860"
exec node "$APP_DIR/gateway.mjs"

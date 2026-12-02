# 《牛马 NIOMA》生产部署与系统网络优化指南

本文汇总《牛马 NIOMA》3.0 生产环境的 **Nginx 调优、Linux 内核与系统优化、网络与传输协议栈配置、Node/PM2 运行时控制、Prometheus 观测及 500–1000 人压测验收**。

> 相关部署参考：
> - 多园区机器分工与扩容策略：[`docs/deploy-multi-park.md`](./deploy-multi-park.md)
> - 单机一键安装与自动发版脚本：[`deploy/production/README.md`](../deploy/production/README.md)

---

## 一、生产拓扑与容量预算基准

游戏服务器为单进程有状态架构（20Hz 权威世界 Tick），前端为 Next.js 15 App Router + 磁盘直发静态资源。容量受限于**出口带宽**与 **20Hz Tick 预算（50ms 硬上限，建议稳态 P95 ≤ 15ms）**。

### 1.1 典型规格推荐参数（`/etc/niuma/niuma.env`）

| 参数 / 环境变量 | 轻量单机（2 vCPU / 3.6G / 5Mbps） | 独立高并发单园（4 vCPU / 8G / 50Mbps+） | 说明 |
| :--- | :--- | :--- | :--- |
| `DEPLOY_ROLE` | `all`（Web + Game 同机） | `game`（与 Web 分离） | 单机拆服前参考 `deploy-multi-park.md` |
| `GAME_MAX_EGRESS_KBPS` | `400` | `4000`–`5000` | 物理带宽(KB/s) × 0.85 − Web 静态预留 |
| `GAME_MAX_ONLINE` | `90` | `500`–`1000` | 与准入水位协同：带宽先触顶时自动开启排队闸门 |
| `GAME_TICK_BUDGET_MS` | `25` | `25`–`35` | `Tick P95` 超该阈值时收紧准入速率 |
| `GAME_TRANSPORT` | `auto` | `auto`（推荐装 `uWebSockets.js`） | Linux 有原生绑定走 `uWebSockets.js`，否则回退 `ws` |
| `WEB_HEAP_MB` | `512` | `768`–`1024` | Next.js SSR 堆上限，防止 OOM 抢占游戏服内存 |

### 1.2 出口带宽公式

$$\text{可用游戏带宽 (KB/s)} = \text{公网带宽 (Mbps)} \times 125 \times 0.88 - \text{Web 峰值预留 (KB/s)}$$

> NIOMA 3.0 已启用**统一 7 字节 `u16` 同步**、**静止去脏广播**、**分级 AOI 节流（核心圈 ≤650px 保持 20Hz，外圈 >650px 纯位移降频至 ~6.7Hz）**，在园区工位坐班主场景下单人稳态下行显著低于 1–2 KB/s。

---

## 二、Nginx 深度优化

仓库模板位于 [`deploy/production/nginx/00-niuma-http.conf.template`](../deploy/production/nginx/00-niuma-http.conf.template) 与 [`deploy/production/nginx/niuma-site.conf.template`](../deploy/production/nginx/niuma-site.conf.template)。若需原生零配置开箱即用的 HTTP/3 反代，也可直接选用 [`deploy/production/caddy/Caddyfile.example`](../deploy/production/caddy/Caddyfile.example)。

### 2.1 HTTP/3 (QUIC) 与 HTTP/2 并发流控制

1. **启用 HTTP/3 与 Alt-Svc 发现**：
   ```nginx
   listen 443 ssl;
   listen [::]:443 ssl;
   listen 443 quic;
   listen [::]:443 quic;
   http2 on;

   add_header Alt-Svc 'h3=":443"; ma=86400' always;
   ```
   - 需在云厂商安全组 / 本机防火墙同时放行 **TCP 443** 与 **UDP 443**，Nginx ≥ 1.25 原生支持 `quic`。
2. **抑制浏览器冷启动抢占游戏帧（`http2_max_concurrent_streams 16`）**：
   - 将 HTTP/2 单连接并发流从默认 `128` 压到 `16`，防止玩家首屏拉取 JS/图集 Chunk 时在窄带宽出口上瞬间挤爆 WebSocket 实时包排队。

### 2.2 静态资源零拷贝、预压缩与限流防线

1. **Brotli + Gzip 双预压缩直发**：
   - 客户端构建脚本 [`apps/web/scripts/precompress.mjs`](../apps/web/scripts/precompress.mjs) 会在 `next build` 后为所有 ≥1KB 文本资源生成 `.br`（Brotli Q11）与 `.gz`（Gzip L9）。
   - `nginx` 默认开启 `gzip_static on;` 零 CPU 直发 `.gz`；若服务器编译了 `ngx_brotli` 模块，可在 `00-niuma-http.conf` 取消 `# brotli_static on;` 注释直接命中 `.br`。
   - 精灵图集构建（`packages/pixel-assets`）自动输出无损 `.webp`（`manifest.webp = true`），支持浏览器与 Dedicated Worker 自动优先拉取更小的 WebP 图集并保留 `.png` 回退。
2. **文件句柄与 `stat()` 元数据缓存**：
   ```nginx
   open_file_cache          max=20000 inactive=60s;
   open_file_cache_valid    30s;
   open_file_cache_min_uses 2;
   open_file_cache_errors   on;
   ```
   - 每次部署原子切换目录后需执行 `nginx -s reload` 清空 `open_file_cache`，确保新文件名立即可见。
3. **静态大文件流限速（保护 WebSocket QoS）**：
   - `/_next/static/` 与 `/sprites/` 配置 `limit_rate_after 512k; limit_rate 200k; limit_conn addr 8;`：首屏核心包 512KB 内全速秒开，超出部分单流平滑限速，避免高并发拉图时把游戏 Tick 帧挤出抖动。
4. **`alias` 目录穿越防线**：
   - `location ^~ /_next/static/` 与 `alias @WEB_ROOT@/.next/static/;` 必须**同时保留尾斜杠**（否则 `/_next/static../` 会触发路径穿越）。

### 2.3 WebSocket 零延迟代理与防洪水

- **关闭缓冲 + 禁用 Nagle**：
  ```nginx
  proxy_buffering off;
  proxy_socket_keepalive on;
  tcp_nodelay on;
  proxy_read_timeout 3600s;
  proxy_send_timeout 3600s;
  ```
- **Origin 白名单前置校验**：在 Nginx 侧校验 `$niuma_ws_origin_ok` 直接返回 `403`，避免非法来源占用 Node 文件描述符与准入连接配额。
- **按 IP 限流与并发控制**：
  - `limit_conn niuma_ws 16;`（容纳同寝室/办公网出口 NAT 多人同时在线，同时拦死单 IP 建连洪水）；
  - `limit_req zone=niuma_req burst=10 nodelay;` 保护 `/ws` 握手，防止重连风暴击穿事件循环。

### 2.4 常见 Nginx 坑位清单（Ubuntu 24.04 / 26.04 实测）

| 坑位 | 表现 | 根因与解法 |
| :--- | :--- | :--- |
| **`nginx.conf` 标量指令冲突** | `nginx -t` 报错 `directive is duplicate` | Ubuntu 发行版 `/etc/nginx/nginx.conf` 已声明 `sendfile`、`tcp_nopush`、`ssl_protocols`、`server_tokens`、`gzip`；`00-niuma-http.conf` 仅放增量指令，禁止重复声明 |
| **`add_header` 继承失效** | Worker 报 `SharedArrayBuffer` 不可用或 COEP 被拒 | Nginx 规定一旦 `location` 内写任意 `add_header`，不再继承 `server` 级头；静态资源与 `/` 需各自补全安全头，且同一层切勿重复下发 COOP/COEP |
| **`/health` 双 CORS 头** | 选园页一直卡在“探活中” | 游戏服已自带 `Access-Control-Allow-Origin: *`，Nginx 再加会变两条；必须先 `proxy_hide_header Access-Control-Allow-Origin;` 再重写 |
| **OCSP Stapling 刷屏** | 每次 reload 报 `no OCSP responder URL` | Let's Encrypt 已下线 OCSP 响应，模板禁止启用 `ssl_stapling` |
| **`/metrics` 公网暴露** | 内部堆内存与人数指标泄漏 | `/metrics` 仅允许 `127.0.0.1`、`::1` 及 Prometheus 内网网段访问，外网一律 `deny all` |

---

## 三、Linux 系统与内核优化

### 3.1 文件句柄上限（FD Limit）

每个 WebSocket / QUIC 会话、静态连接与内部管道均消耗 FD，默认 `1024` 在数十人在线或压测时会立即触发 `EMFILE`。

1. **PAM 用户态限制**（[`deploy/production/system/limits-niuma.conf`](../deploy/production/system/limits-niuma.conf) → `/etc/security/limits.d/99-niuma.conf`）：
   ```conf
   ubuntu soft nofile 65535
   ubuntu hard nofile 65535
   root soft nofile 65535
   root hard nofile 65535
   ```
2. **Systemd 服务级限制**：非登录 Shell 启动的 `systemd` 单元不读取 `/etc/security/limits.conf`，必须在 `.service` 中显式声明 `LimitNOFILE=65535`。
3. **系统全局句柄上限**：`fs.file-max = 2097152`。
4. **生效验证**：
   ```bash
   ulimit -n
   cat /proc/$(pgrep -f "game-server" | head -n1)/limits | grep "Max open files"
   ```

### 3.2 内存管理与防 Swap 抖动

游戏服 20Hz 主循环（50ms 间隔）对 Page Fault 极其敏感，一旦热点对象或 V8 堆被换出到磁盘 Swap，就会引发连续数百毫秒的长帧：

```conf
vm.swappiness = 10
vm.vfs_cache_pressure = 50
```

- **`vm.swappiness = 10`**：优先回收文件页缓存（Page Cache），尽量避免匿名内存（Node.js 堆）进入 Swap。
- **建议关闭透明大页（THP）整理卡顿**：在高并发实时服节点上，将 `/sys/kernel/mm/transparent_hugepage/defrag` 设为 `defer+madvise` 或 `madvise`，避免内核同步内存碎片整理停顿主线程。

### 3.3 构建期 CPU 隔离（2 vCPU 同机部署）

- 在 2 vCPU 同机运行发版时，`next build` 会吃满双核约 30–60 秒，导致游戏 Tick 出现长尾。
- 推荐做法：
  1. 用 `nice -n 15 ionice -c3` 包裹部署脚本的构建阶段，把实时 CPU 与磁盘 IO 让给 20Hz 游戏服；
  2. 或在 CI/独立构建机生成产物，线上仅做 `rsync` + 原子切换。

---

## 四、网络与传输协议栈调优

内核网络模板位于 [`deploy/production/system/99-niuma-sysctl.conf`](../deploy/production/system/99-niuma-sysctl.conf)（安装至 `/etc/sysctl.d/99-niuma.conf` 后执行 `sysctl --system` 生效）。

### 4.1 拥塞控制与小包低延迟

| 内核参数 | 推荐值 | 优化意图 |
| :--- | :--- | :--- |
| `net.core.default_qdisc` | `fq` | 公平队列调度器，BBR 前置依赖，平滑突发流量避免排队膨胀（Bufferbloat） |
| `net.ipv4.tcp_congestion_control` | `bbr` | BBR 拥塞控制：公网轻微丢包时不暴跌发送窗口，保持移动同步顺滑 |
| `net.ipv4.tcp_slow_start_after_idle` | `0` | **关键项**：禁止连接短暂静默后重置拥塞窗口（工位坐班场景发呆后再起身走动不再经历慢启动） |
| `net.ipv4.tcp_notsent_lowat` | `16384` | 限制内核未发送排队字节低于 16KB 才写回，降低协议栈排队延迟、配合应用层零 GC 背压 |
| `net.ipv4.tcp_fastopen` | `3` | 开启客户端与服务端 TFO，加快重连握手 |
| `net.ipv4.tcp_mtu_probing` | `1` | 遭遇黑洞 MTU 时自动探测回退，避免包分片丢包 |

### 4.2 高并发连接队列与 QUIC/UDP 缓冲

```conf
# 全连接与半连接队列（防 500–1000 人重连或开园脉冲 SYN 溢出丢包）
net.core.somaxconn = 65535
net.core.netdev_max_backlog = 16384
net.ipv4.tcp_max_syn_backlog = 8192

# 扩大本地端口范围并快速复用 TIME_WAIT 端口
net.ipv4.ip_local_port_range = 10000 65000
net.ipv4.tcp_tw_reuse = 1
net.ipv4.tcp_fin_timeout = 15

# TCP/UDP 读写缓冲（适配 HTTP/3 QUIC 与高并发长连接）
net.core.rmem_default = 262144
net.core.wmem_default = 262144
net.core.rmem_max = 16777216
net.core.wmem_max = 16777216
net.ipv4.tcp_rmem = 4096 87380 16777216
net.ipv4.tcp_wmem = 4096 65536 16777216
net.ipv4.udp_rmem_min = 16384
net.ipv4.udp_wmem_min = 16384
```

> **多 NIC 队列/软中断检查**：如果部署在 4 核及以上虚拟机且并发 ≥ 500，检查网卡多队列是否开启（`ethtool -l eth0`）以及 `irqbalance` 是否在运行，避免全部网络软中断（`ksoftirqd`）打满 CPU 0 导致游戏主线程饥饿。

### 4.3 TLS 1.3 性能优化

- **证书选型**：优先使用 **ECDSA P-256** 证书（签名验证开销远低于 RSA-2048/4096）；
- **会话复用与首包直达**：`ssl_session_cache shared:SSL:20m;`、`ssl_session_timeout 1d;`、`ssl_buffer_size 4k;`（4K 小缓冲让 TLS 记录一次随第一个 RTT 发出）、`ssl_early_data on;`（配合 Nginx 的 `Early-Data` 透传，二次重连 0-RTT）。

### 4.4 应用层传输双引擎

1. **服务端（`apps/game-server/src/net/server-transport.ts`）**：
   - `GAME_TRANSPORT=auto`（默认）：生产 Linux 环境安装原生 `uWebSockets.js` 后优先使用 C++ `libusockets` / `epoll` 事件环，未安装或 Windows 开发环境自动无感回退 `ws`（`perMessageDeflate: false` 关闭帧压缩，省 CPU 与内存碎片）。
2. **客户端（`apps/web/lib/net/transport.ts`）**：
   - 若部署了 HTTP/3 WebTransport 网关（设置 `NEXT_PUBLIC_GAME_WT_URL`），客户端优先发起 QUIC 握手（800ms 超时保护，不通则自动秒退 WSS）；
   - 高频纯位移 `C2S_MOVE` 走无队头阻塞的 QUIC **Datagram**，方向/姿态/跳/发泄等边沿事件自动路由至可靠有序流。

---

## 五、Node.js / PM2 运行时、观测与压测验收

### 5.1 PM2 与 Node 内存参数

- 游戏服为单进程内存权威，**禁止开启 PM2 `cluster` 多实例**（会裂脑成多个独立世界）。
- 建议显式限制堆上限，促使 V8 在逼近阈值前主动增量回收而非无上限膨胀后触发大停顿：
  ```bash
  node --max-old-space-size=1024 /srv/niuma/app/game/dist/index.mjs
  ```
- 启用 `esbuild` 单文件打包产物（`npm run build --workspace=apps/game-server` 输出 `dist/index.mjs`，内置 `--external:uWebSockets.js`），显著减少运行期模块解析与内存常驻。

### 5.2 Prometheus `/metrics` 与核心告警指标

游戏服内置零依赖 Prometheus `0.0.4` 指标暴露（`GET /metrics`，Nginx 层已限制仅本机/内网抓取）：

| 指标名称 | 类型 | 健康目标 / 告警建议 |
| :--- | :--- | :--- |
| `nioma_tick_duration_ms{quantile="0.95"}` | Summary | 稳态 `< 10ms`；超过 `25ms` 触发准入降速告警 |
| `nioma_tick_duration_ms{quantile="0.99"}` | Summary | `< 40ms`（50ms 为 20Hz 物理红线） |
| `nioma_npc_update_duration_ms` | Summary | 已做 4Hz 无人休眠降频，稳态 `< 2ms` |
| `nioma_egress_kbps` | Gauge | 需低于 `GAME_MAX_EGRESS_KBPS`（触发准入闸门前 85% 水位预警） |
| `nioma_heap_used_bytes` / `nioma_rss_bytes` | Gauge | 关注 24h 斜率，平稳无线性泄漏 |
| `nioma_players_online` / `nioma_npcs_active` | Gauge | 观测真人峰值与排队状态 |

示例 `prometheus.yml` 抓取段：

```yaml
scrape_configs:
  - job_name: niuma-game
    scrape_interval: 10s
    static_configs:
      - targets: ['127.0.0.1:3001']
```

### 5.3 上线前压测与验证清单

1. **本机启动构建产物**：
   ```bash
   npm run build --workspace=apps/game-server
   node apps/game-server/dist/index.mjs
   ```
2. **波次并发机器人压测**（必须在服务端本机执行，避免测到公网家庭宽带瓶颈）：
   ```bash
   # 500 并发（每 250ms 放入 50 人，模拟开园脉冲）
   GAME_MAX_ONLINE=1000 GAME_MAX_EGRESS_KBPS=20000 \
   BENCH_BOTS=500 BENCH_WAVE_SIZE=50 BENCH_WAVE_DELAY_MS=250 BENCH_MS=30000 \
   npm run bench
   ```
   压测结束会自动打印 `/health` 与 `/metrics` 中的 `nioma_tick_duration_ms` P50/P95/P99、堆内存与人均下行带宽。
3. **Nginx / 内核快速核验命令**：
   ```bash
   nginx -t && systemctl reload nginx
   sysctl net.ipv4.tcp_congestion_control net.core.somaxconn net.core.rmem_max
   curl -I https://你的域名/_next/static/...   # 确认命中 Content-Encoding: br 或 gzip，且 COOP/COEP 仅一条
   curl -s http://127.0.0.1:3001/metrics | head -n 20
   ```

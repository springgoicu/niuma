# AGENTS.md

面向 AI 助手与工程师的《牛马 NIOMA》工程协作规范。

## 开发命令与环境（npm workspaces）

- 运行全量检查（Node ≥ 20，Windows PowerShell 5.1 请用 `; if ($?) { ... }` 串联，勿用 `&&`）：
  - `npm run typecheck` — 四包全量类型检查
  - `npm run test` — Vitest 全仓单元与 React 组件渲染测试（`apps/**` 与 `packages/**` 下 `*.test.{ts,tsx}`）
  - `npm run build` — 生成像素图集并构建 Next.js 生产包（含 `.gz` 预压缩）
  - `npm run assets` — 按 `packages/pixel-assets/src/layout.ts` 重新生成角色精灵图集与品牌图
  - `npm run bench` — 200 机器人服务端压测（需先启动服务器）
  - `npm run changelog:check` — 提交前校验 `apps/web/data/release-notes.json`

## 单仓结构边界

- `packages/shared-types` — 前后端与 Worker 唯一同构契约（类型、OpCode、二进制编解码、世界布局、`collision.ts`）；**严禁引入 Pixi、React、DOM 或 Node 专属 API**。
- `packages/pixel-assets` — 零原生依赖的程序化 64×64 像素图集生成器（列号只追加，不可移动 `0..33` 既有列）。
- `apps/game-server` — Node.js `ws` + 20Hz 权威世界服务器；`apps/web` — Next.js 15 App Router + Dedicated Worker `OffscreenCanvas` 渲染客户端。

## 性能、零 GC 与实时同步铁律

1. **热路径零 GC（Zero-GC）**：
   - 服务端 20Hz（`TICK_MS = 50`：`runTick`、`refreshView`、`resolveWalkInto`）与客户端 60fps 渲染循环（`tick`、`tickBubbles`、`SortLayer.update`、`LightmapLayer.render`、`minimap-draw`）禁止每帧/每 Tick 新建对象、闭包、数组或拼接字符串；统一复用 SoA `TypedArray`、静态缓冲区与原始字段脏检查。
2. **变更驱动同步（Event-Driven Sync）**：
   - 状态广播严禁无差别每秒向全员轮询重发未变数据（仅在实体状态、姿态或位置发生真实变更时定向下发，旁观者共享预编码快照）。
3. **时间口径唯一**：
   - 服务端玩法与冷却一律用 `clock.now()`；客户端倒计时与跨日判定一律用 `serverNow()` / `serverDateKey()`，禁止裸用 `Date.now()` / `new Date()`（仅面板返回键守卫、重连退避与日志除外）。
4. **渲染与视觉硬约束**：
   - 全局光源上限 `MAX_LIGHTS = 96`（`apps/web/lib/game/lighting/light-registry.ts`），常驻场所光保持预算区间；
   - 角色/建筑像素绘法严禁纯黑 `0x000000` 与中性死灰，描边统一走有色深靛（`VENUE_OUTLINE = 0x2a3142`）；参考内置 Skill `.codebuddy/skills/pixel-venue-polish/SKILL.md`。

## 协议与落盘边界

- **二进制协议**：OpCode 只追加不复用，废弃号永久保留作墓碑；有效 `C2S_*` 上行包在 `apps/game-server/src/net/guard.ts` 注册，未注册的旧编号直接判定为 `PACKET_UNKNOWN` 丢弃。
- **共享运行态落盘**：`world-state.json`（v8）只落盘 `profiles`（匿名设备号、最近昵称与最近进园时刻）、`plazaCanvas`（广场今日画板的 96×64 4bit 位图 + 园区日期键，读档时日期不符即丢弃，零点由服务端统一清空）与 `suggestionBoard`（留言建议板的条目、状态与园区回复，含只落盘不下发的作者设备号与隐藏标记）；会话、聊天、考勤、外观及瞬态玩法仅存进程内存与浏览器 `localStorage`。
- **听歌台音源边界**：唯一音源为 GD 音乐台聚合接口 `https://music-api.gdstudio.xyz/api.php`，平台按 `netease → tencent → kuwo` 回退；演奏音频必须由浏览器直连上游 CDN 直链，**园区服务器的音频带宽必须保持为 0**。允许存在的服务端路由只有 `apps/web/app/api/music/route.ts` —— 仅在浏览器直连被上游风控拦截时转发几 KB 的**元数据 JSON**（参数走白名单，不接受客户端传 URL），**禁止**把它改造成音频流代理，也禁止接入任何商业平台的破解或逆向接口，更不得把音频文件放进仓库或本机目录。内置合成曲 `synth` 与 Openverse 通路已整体删除，不得恢复。

## 文档与提交流程

- **视觉与系统约束的唯一来源**：[`docs/art-direction-q-version.md`](docs/art-direction-q-version.md)。
  动地图/建筑/道具/UI/移动前先读；含色板、树丛规格、建筑名实规则、广场结构、门牌几何、
  水面与路网口径、移动碰撞算法、AI 出图流程、验收清单与变更记录。
- 仓库保留的核心文档：`README.md`、`AGENTS.md`、[`docs/collision-system.md`](docs/collision-system.md)、[`docs/deploy-multi-park.md`](docs/deploy-multi-park.md)、[`docs/deploy-optimization-guide.md`](docs/deploy-optimization-guide.md)、[`docs/moderation/lexicon.md`](docs/moderation/lexicon.md) 与 [`deploy/production/README.md`](deploy/production/README.md)。
- 仅在准备 `git commit` 时，按**玩家可感知结果**（单行中文 ≤ 80 字，严禁出现文件名/函数名/IP/URL/密钥等内部信息）向 `apps/web/data/release-notes.json` 的 `entries` 头部追加一条更新，并通过 `npm run changelog:check` 后同次提交；日常迭代调试不频繁改写该文件。

# 牛马 NIOMA

一座永不下班的 2D 像素多人在线办公园区。选一头牛或一匹马，走进工位、打字聊天、坐下躺平。

**在线游玩：<https://bangying.top>** —— 无需注册，浏览器直接进入。

> **本仓库范围**
>
> 公开的是**架构层**：前后端与 Worker 唯一同构的类型契约（`packages/shared-types`）、
> 手写二进制协议的帧定义与墓碑、世界布局与碰撞、内容审核词库规范，以及多园区部署配置。
>
> 客户端渲染与玩法实现不在本仓库，线上站以本文顶部链接为准。
>
> 本站长期使用并认可 [LINUX DO](https://linux.do) 社区 —— 真诚、友善、团结、专业。

## 技术栈

| 层 | 选型 |
|---|---|
| Monorepo | npm workspaces + TypeScript 5（strict） |
| Web | Next.js 15 App Router · React 19 · Tailwind CSS v4 · Zustand 5 |
| 渲染 | PixiJS 8（Dedicated Worker + OffscreenCanvas，`?gpu=webgpu` 灰度 WebGPU）· bitecs 0.4（SoA + TypedArray） |
| 服务 | Node.js `ws` WebSocket · 20Hz 固定 Tick · 512px 空间哈希 AOI |
| 协议 | 手写二进制帧（`0x01`–`0x6a`，中间含历史墓碑），移动包 8 或 14 字节；无 JSON、无轮询 |
| 数据 | 进程内存（唯一真相）+ 浏览器 `localStorage` 会话 + `world-state.json` v8 共享运行态快照（匿名档案 / 今日画板 / 留言板）；无数据库、无 ORM |

## 快速开始

```bash
npm install
npm run typecheck
npm run test
```

需要 Node ≥ 20。依赖统一走 npm workspaces，无需全局安装 pnpm 或 Bun。

本仓库只含契约层与部署配置，不包含可运行的客户端与服务端进程；完整工程的启动方式见线上站。

## 目录

```
packages/shared-types 同构契约：类型、OpCode、定点量化、32 字节外观编解码、世界布局与地形碰撞
deploy/production     主站与游戏服生产部署：systemd、nginx、caddy、webhook、安装与巡检脚本
deploy/modelscope     ModelScope 镜像部署（Dockerfile / 入口脚本 / 网关）
docs/moderation       词库格式、维护流程与自检
docs/deploy-multi-park.md         多园区部署手册（1…N 台）：角色分配、环境变量、扩容与回滚
docs/deploy-optimization-guide.md 生产部署优化指南：Nginx、Linux 系统、网络栈、传输层与压测验收
docs/collision-system.md          地形与实体碰撞判定
docs/protocol-tombstones.md       已废弃 OpCode 清单，号段永久留空
AGENTS.md                         工程协作规范：热路径零 GC、变更驱动同步、时间口径
```

## 二进制协议

全部小端。移动包 8 字节，带时序时 14 字节：

```
[op 1B][entityId 2B][x 2B][y 2B][state 1B]
+ [clientSequence 2B][clientTimestampMs 4B]   // 可选
```

- 坐标：1/8 像素定点，u16 覆盖 8192×8192 世界
- state：`dir(2b) | pose(2b) | wave(1b) | moving(1b) | vent(1b) | jump(1b)`；
  后三位是一次性叠加动作，与姿态正交，播完由客户端清位
- 外观：32 字节定长（物种 1 + RGB565 十一色 22 + 部件 4 + 配件 4 + 保留 1），配件槽为 头饰 / 眼镜 / 颈饰 / 发型
- 枚举编号当前最高在用为 `0x7a`（S2C_REGION_POPULATION）。未注册的上行包在 `guard.ts` 直接判定为 `PACKET_UNKNOWN` 丢弃；
- 已废弃号段永久留空、禁止复用，完整清单见 [`docs/protocol-tombstones.md`](docs/protocol-tombstones.md)。

**移动与实体（0x01–0x06）**

| 值 | 名称 | 方向 | 长度 | 结构 |
|---|---|---|---|---|
| 0x01 | C2S_MOVE | ↑ | 8 / 14 | `[op][id u16][x u16][y u16][state u8]`（可带 `[seq u16][ts u32]`） |
| 0x02 | S2C_SYNC_ENTITIES | ↓ | 7 + n×6/7 | 头 `[op][tick u32][count u16]` + 条目（紧凑 6B：id 10b + x/y 各 15b @1/4px + state 8b；旧 7B：id u16 + x/y u16 + state） |
| 0x03 | C2S_ACTION | ↑ | 4 | `[op][entityId u16][action u8]`（0 坐 / 1 躺 / 2 起身） |
| 0x04 | S2C_CHAT_BROADCAST | ↓ | 9 + utf8 | `[op][entityId u16][msgId u16][colorIndex u8][mode u8][len u16][utf8]` |
| 0x05 | S2C_ENTITY_SPAWN | ↓ | 41 + 名 + 尾段 | `[op][id u16][x u16][y u16][state u8][nameLen u8][name][外观 32B]` |
| 0x06 | S2C_ENTITY_DESPAWN | ↓ | 4 | `[op][id u16][reason u8]`（0 出视野 / 1 断线） |

**会话、聊天、队列与座位（0x10–0x1f）**

| 值 | 名称 | 方向 | 长度 | 结构 |
|---|---|---|---|---|
| 0x10 | C2S_HELLO | ↑ | 34 + 名 | `[op][nameLen u8][name][外观 32B]` + 可选尾段 |
| 0x11 | S2C_WELCOME | ↓ | 12 (+1 / +5) | `[op][id u16][tick u32][x u16][y u16][state u8]` + `[format u8]` + `[0xf9][sec u32]` |
| 0x12 / 0x13 | C2S_SET_APPEARANCE / S2C_APPEARANCE | ↑ ↓ | 33 / 35 | `[op][32B 外观]` / `[op][entityId u16][32B 外观]` |
| 0x14 / 0x15 | C2S_PING / S2C_PONG | ↑ ↓ | 5 / 5或11 | `[op][ts u32]`；回包可再带 `[serverSec u32][tzOffsetMin i16]` |
| 0x16 | C2S_CHAT | ↑ | 5 + utf8 | `[op][colorIndex u8][mode u8][len u16][utf8]`（硬切） |
| 0x17 / 0x18 | S2C_QUEUE_STATUS / S2C_QUEUE_REJECTED | ↓ | 16 / 2 | 位次快照：ticket u32 + 位次 / 队列长度 / 预计等待 / 容量 u16 + 主导维度 u8 + 水位千分比 u16；拒绝只看 reason |
| 0x19 | S2C_SEAT_STATE | ↓ | 3 + 4n | `[op][count u16]` + n×`[seatId u16][occupant u16]`（0 = 空出） |
| 0x1a | S2C_CHAT_REJECTED | ↓ | 2 | `[op][reason u8]` |
| 0x1b / 0x1c | C2S_SET_STATUS / S2C_STATUS | ↑ ↓ | 3+n / 5+n | `[op][len u16][utf8]` / `[op][entityId u16][len u16][utf8]` |
| 0x1d | S2C_SYSTEM_NOTICE | ↓ | 5 + utf8 | `[op][kind u8][entityId u16][len u16][utf8]` |
| 0x1e / 0x1f | C2S_CHAT_HISTORY / S2C_CHAT_HISTORY | ↑ ↓ | 4 / 3+Σ | 请求 `[op][beforeMsgId u16][limit u8]`（0 = 最新页）；回包 `[op][flags u8][count u8]` + 每条含 msgId / entityId / ageSec / 名字 / 正文，单包预算 2048B |

**在园互动、执法与急救（0x21–0x32、0x44、0x5e–0x5f、0x6a）**

| 值 | 名称 | 方向 | 长度 | 结构 |
|---|---|---|---|---|
| 0x21 | S2C_VENT | ↓ | 9 / 10 | `[op][attackerId u16][targetId u16][x u16][y u16]`(+`[flags u8]`)；空放 targetId = 0 |
| 0x22 / 0x23 | C2S_CAREER / S2C_CAREER | ↑ ↓ | 2+n / 4+n | `[op][len u8][payload]` / `[op][entityId u16][len u8][payload]`，v4 定长 24B + 省份 |
| 0x28 / 0x29 | C2S_SET_NAME / S2C_NAME | ↑ ↓ | 3+n / 5+n | `[op][len u16][utf8]` / `[op][entityId u16][len u16][utf8]` |
| 0x30 | S2C_JAIL | ↓ | 9 | `[op][entityId u16][phase u8][flags u8][seconds u16][guardId u16]`（警告 / 出动 / 押送中 / 松手） |
| 0x31 | S2C_AMBULANCE | ↓ | 8 | `[op][id u8][state u8][x u16][y u16][flags u8]`，bit0 警报 / bit1 载人 |
| 0x32 | S2C_PATIENT | ↓ | 6 | `[op][entityId u16][state u8][seconds u16]` |
| 0x44 | S2C_PLAYER_EFFECT | ↓ | 11 | `[op][effect u8][sourceId u16][targetId u16][extraId u16][durationMs u16][flags u8]`，bit0 = 接收者本人 / bit1 = 被挡下 |
| 0x5e | S2C_ACTIVITY | ↓ | 9+utf8 | 全园区播报：`[op][kind u8][actorId u16][x u16][y u16][len u8][utf8]`，文案上限 120 字节 |
| 0x5f | C2S_ACTIVITY | ↑ | 3 | `[op][kind u8][sub u8]`，纯观感白名单（坐 / 躺 / 起身 / 跳 / 挥手），每玩家 1 条/秒 |
| 0x6a | S2C_FALL_EVENT | ↓ | 6 | `[op][kind u8][targetId u16][durationMs u16]`，执法链路的滑倒 / 翻滚演出 |

**广场互动与区域人数（0x6e–0x7a）**

| 值 | 名称 | 方向 | 长度 | 结构 |
|---|---|---|---|---|
| 0x6e | C2S_BOARD_REQUEST | ↑ | 1 | `[op]`，今日画板全量请求 |
| 0x6f | C2S_BOARD_PAINT | ↑ | 2 + 3n | `[op][count u8]` + n×`[idx u16][color u8]`，1–64 条 |
| 0x70 | S2C_BOARD_SNAPSHOT | ↓ | 6 + 日 + 位图 | `[op][flags u8][dayLen u8][day ascii][paletteVer u8][w u8][h u8]` + 4bit 位图 |
| 0x71 | S2C_BOARD_PAINT | ↓ | 3 + 3n | `[op][count u16]` + n×`[idx u16][color u8]`，≤512 条 |
| 0x72 | S2C_BOARD_CLEARED | ↓ | 2 + 日 | `[op][dayLen u8][day ascii]`，跨天清空 |
| 0x73 | C2S_SUGGESTION_LIST | ↑ | 4 | `[op][beforeId u16][limit u8]`，beforeId = 0 取最新页 |
| 0x74 | C2S_SUGGESTION_POST | ↑ | 3 + utf8 | `[op][len u16][utf8]`，长度由服务端再钳一次 |
| 0x75 | S2C_SUGGESTION_LIST | ↓ | 7 + Σ | `[op][flags u8][count u8][total u16][pending u16]` + count × entry |
| 0x76 | S2C_SUGGESTION_POSTED | ↓ | 1 + entry | `[op]` + 服务端分配的 entry |
| 0x77 | S2C_SUGGESTION_REJECTED | ↓ | 2 | `[op][reason u8]` |
| 0x78 | C2S_SET_MUSIC | ↑ | 3 + utf8 | `[op][len u16][utf8]`，空字符串表示停止 |
| 0x79 | S2C_MUSIC | ↓ | 5 + utf8 | `[op][entityId u16][len u16][utf8]` |
| 0x7a | S2C_REGION_POPULATION | ↓ | 7 | `[op][corporate u16][service u16][plaza u16]`，约 2s 节流下发 |

**HELLO / SPAWN 尾部扩展段**（按追加顺序，读端读到不认识的魔数即停）

| 魔数 | 段 | 长度 | 用途 |
|---|---|---|---|
| `1` | resume | 8 | `[ver][x u16][y u16][state u8][seatId u16]`，落点续站 |
| `0xff` | 常驻状态 | 2 + n | `[len u8][utf8]`，≤ 48B |
| `0xfd` | 同步能力 | 2 | `[format u8]`（1 = 6 字节紧凑条目）；SPAWN 里同号段承载角色 `role` |
| `0xfc` | 考勤摘要 | 2 + n | v4 定长 24B + 省份（≤ 30B）；缺段回退「未上报」 |
| `0xfa` | 会话续算 | 5 | `[sec u32]`，上限 86400s |
| `0xf8` | 设备号 | 9 | 8 字节二进制，用于匿名档案聚合 |
| `0xfe` | 已在线秒 | 5 | 仅 SPAWN，`[onlineSec u32]` |

客户端与服务端共用 `packages/shared-types/src/protocol.ts`，不允许各自实现一份。

## 内容审核

园区里只有两处自由文本，走的是同一套规则：

- **工牌名**：入场页与捏人页保存时就地校验。命中政治类不允许上岗；命中污言秽语打码后允许进入。
  服务端在 `C2S_HELLO` 再判一次兜底，伪造客户端也送不出违规名字。
- **园区频道**：政治类整条不广播，发送者收到 `S2C_CHAT_REJECTED` 回执；污言秽语打码后照常广播，
  发送者与旁听者看到的是同一份。

匹配前统一做 NFKC、去噪（空格 / 标点 / 零宽字符）、叠字折叠与数字替字，`敏 感 词`、`ＳＨＩＴ`、`sh1t`
这类写法都逃不掉。词库分两层：内置表随版本发布，服务端可用外置 JSON 覆盖或追加。

| 项 | 默认 | 说明 |
|---|---|---|
| `GAME_MODERATION_LEXICON` | 空 | 外置词库 JSON 路径；为空只用内置表。文件不可用时降级到内置表并告警，不阻断启动 |
| 导入 | — | 导入与自检脚本随完整工程提供，格式与许可证要求见词库规范文档 |

政治类词条**不随仓库发布**：内置表只有中性占位条目，真实词条必须由合规清单提供，写成外置文件。
不配置 `GAME_MODERATION_LEXICON` 时，政治类实际不会拦截任何内容。格式与上线流程见
[`docs/moderation/lexicon.md`](docs/moderation/lexicon.md)。

## 多园区

园区不是分片，是**并列的独立世界**：一座园区 = 一个 game-server 进程，之间没有任何连接。
这条能成立是因为每座园区只写自己的本地快照，园区之间没有共享状态，
也就没有分片协议、路由表或一致性窗口。

- **列表**由服务端 `GAME_PARKS` 下发（JSON 数组：`id` / `name` / `ws` / `health`），数组第一项就是主园区；
  客户端只持有 `parkId`，端点一律由白名单翻译。存档被改成 `?park=wss://evil` 只会回落到第一座园区。
- **入场自动分流**：捏人完成、首页回访、直接访问 `/play` 都不再选园，默认送主园区；主园区闸门关闭
  （满员 / 过载 / 熔断）或三维水位触顶时才按配置顺序分流到第一座有余量的副园区，并给出提示。
  两座都满时仍留在主园区排队，由服务端准入接管。
- **探活**：分流判断在浏览器里做（`/health` 允许相对路径，由 nginx 反代到本机游戏服）。只配一座园区时
  不探活直接进；主园区不可达就用第一座可达的园区顶替；全都不可达才如实显示「连接中断，正在重连」。
- **手动换园**：园内右上角「切换园区」进 `/enter`，可看各园区在线人数、延迟与闸门状态；选满员园区照进，
  排队交给服务端。`niuma:park:v1` 只用于这里的「上次」标记与返回链接，不再决定自动入场。
  只配一座园区时 `/enter` 直接 307 到 `/play`，单机部署看不到这个页面。
- **落点按园区隔离**：`niuma:session:v1` 带一个 `park` 字段，换园区时丢弃 resume，角色从新园区门口开始。
  不升 `v`——升版本会让所有老玩家的落点一起失效。
- **回滚**：`GAME_PARKS` 只留一项并重启 Web，行为自动退化成单园区直接进入，代码不动。

部署（主站机器与游戏服机器的角色分配、环境变量、nginx、扩容清单、探活与故障排查）见
[`docs/deploy-multi-park.md`](docs/deploy-multi-park.md)。

## 环境变量

**游戏服务器**：

| 变量 | 默认 | 说明 |
|---|---|---|
| `GAME_SERVER_PORT` / `GAME_SERVER_HOST` | `3001` / `0.0.0.0` | 监听地址 |
| `GAME_SERVER_MAX_MPS` | `120` | 单连接每秒最大消息数，超出丢弃 |
| `GAME_PARK_ID` / `GAME_PARK_NAME` | `main` / `主园区` | 园区身份，`/health` 原样下发 |
| `GAME_SPAWN_RADIUS` | `56` | 出生点散布半径 |
| `GAME_TZ_OFFSET_MIN` | 宿主机时区 | 园区时区（分钟），切日 / 零点 / 夜班都按它算 |
| `GAME_MOVE_MAX_HZ` / `GAME_MOVE_HARD_HZ` | `25` / `35` | 移动包软上限（超出丢弃）与硬上限（踢线） |
| `GAME_CHAT_COOLDOWN_MS` | `500` | 两句聊天最小间隔，0 关闭该层 |
| `GAME_CHAT_HISTORY_CAPACITY` / `_TTL_MS` / `_PAGE` | `200` / `3600000` / `10` | 聊天环形缓冲条数、补发时长上限、每页条数（钳到 ≤ 30） |
| `GAME_ALLOWED_ORIGINS` | 空（走内置白名单，localhost 恒放行） | WS 握手 Origin 白名单 |
| `GAME_JAIL_ENABLED` | `1` | 小黑屋判定与押送开关 |
| `GAME_MODERATION_LEXICON` | 空 | 外置词库 JSON 路径，空则只用内置表 |
| `GAME_STATE_PATH` / `_SAVE_MS` / `_MAX_PROFILES` | `data/world-state.json` / `1000` / `512` | 共享运行态快照（v8）：路径、落盘防抖、匿名档案上限（空串即关闭持久化） |
| `GAME_DEBUG_PACKETS` | 未设（`=1` 开） | 收包调试日志 |

压测侧：`BENCH_URL` / `BENCH_HEALTH` / `BENCH_BOTS`(200) / `BENCH_MS`(20000) / `BENCH_SPREAD`(600) /
`BENCH_IDLE` / `BENCH_FORMAT` / `BENCH_QUEUE_PROBE`。

## 许可证

[MIT](LICENSE)

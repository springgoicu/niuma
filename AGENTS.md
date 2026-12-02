# AGENTS.md

面向 AI 助手与工程师的《牛马 NIOMA》工程协作规范。本仓库只含契约层与部署配置，完整工程不在此仓库。

## 开发命令与环境（npm workspaces）

- 运行检查（Node ≥ 20，Windows PowerShell 5.1 请用 `; if ($?) { ... }` 串联，勿用 `&&`）：
  - `npm run typecheck` — 全量类型检查
  - `npm run test` — Vitest 单元测试（`packages/**` 下 `*.test.ts`）

## 结构边界

- `packages/shared-types` — 前后端与 Worker 唯一同构契约（类型、OpCode、二进制编解码、世界布局、`collision.ts`）；**严禁引入 Pixi、React、DOM 或 Node 专属 API**。

## 性能、零 GC 与实时同步铁律

1. **热路径零 GC（Zero-GC）**：
   - 服务端 20Hz（`TICK_MS = 50`：`runTick`、`refreshView`、`resolveWalkInto`）禁止每 Tick 新建对象、闭包、数组或拼接字符串；统一复用 SoA `TypedArray`、静态缓冲区与原始字段脏检查。
2. **变更驱动同步（Event-Driven Sync）**：
   - 状态广播严禁无差别每秒向全员轮询重发未变数据（仅在实体状态、姿态或位置发生真实变更时定向下发，旁观者共享预编码快照）。
3. **时间口径唯一**：
   - 玩法与冷却一律用服务端时钟，禁止裸用 `Date.now()` / `new Date()`（日志、面板返回键守卫与重连退避除外）。

## 协议与落盘边界

- **二进制协议**：OpCode 只追加不复用，废弃号永久保留作墓碑；未注册的上行编号直接判定为 `PACKET_UNKNOWN` 丢弃。完整清单见 [`docs/protocol-tombstones.md`](docs/protocol-tombstones.md)。
- **共享运行态落盘**：`world-state.json`（v8）只落盘 `profiles`（匿名设备号、最近昵称与最近进园时刻）、`plazaCanvas`（广场今日画板的 96×64 4bit 位图 + 园区日期键，读档时日期不符即丢弃，零点由服务端统一清空）与 `suggestionBoard`（留言建议板的条目、状态与园区回复，含只落盘不下发的作者设备号与隐藏标记）；会话、聊天、考勤、外观及瞬态玩法仅存进程内存与浏览器 `localStorage`。

## 文档与提交

- 仓库保留的核心文档：`README.md`、`AGENTS.md`、[`docs/collision-system.md`](docs/collision-system.md)、[`docs/deploy-multi-park.md`](docs/deploy-multi-park.md)、[`docs/deploy-optimization-guide.md`](docs/deploy-optimization-guide.md)、[`docs/moderation/lexicon.md`](docs/moderation/lexicon.md) 与 [`deploy/production/README.md`](deploy/production/README.md)。
- 提交前确保 `npm run typecheck` 与 `npm run test` 通过。

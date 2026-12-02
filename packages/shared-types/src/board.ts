/**
 * 广场「今日画板」共享契约。
 *
 * 一块 96×64 的像素画布，全服玩家共用同一天的作品：
 * - 每格 4bit（0 = 纸底/橡皮，1..12 = 调色板色号），全量 3072 字节，一个下行包就能发完；
 * - 颜色被锁进项目色板，天然挡住纯黑与荧光色，客户端不需要做任何自由取色校验；
 * - 本文件只做纯数组运算，禁止 Pixi / React / DOM / Node 依赖（服务端与 Worker 共用）。
 *
 * 画布「当天」口径由服务端时钟决定，客户端只展示倒计时，不自行判定跨天。
 */

/** 画布列数：与场景里的画纸 1 格 = 1 世界像素 */
export const BOARD_WIDTH = 96;
/** 画布行数 */
export const BOARD_HEIGHT = 64;
/** 总格数（6144） */
export const BOARD_CELLS = BOARD_WIDTH * BOARD_HEIGHT;
/** 4bit 打包后的字节数（3072） */
export const BOARD_BYTES = BOARD_CELLS >> 1;

/** 调色板版本：客户端自检，版本不一致时按服务端快照重绘，不做迁移 */
export const BOARD_PALETTE_VERSION = 1;

/**
 * 画板调色板：下标 0 是纸底（等同橡皮），1..12 是可画色。
 *
 * 取自 `props.ts` 的园区色板：深墨 / 木棕 / 赭红 / 陶土 / 麦金 / 草绿 / 墨绿 /
 * 薄荷 / 天青 / 薰衣草 / 蜜桃。刻意不含纯黑 `0x000000` 与中性灰。
 */
export const BOARD_PALETTE = [
  0xfff6e0, // 0 纸底
  0x232a3a, // 1 深墨
  0x5f4526, // 2 深木棕
  0x8a6446, // 3 木棕
  0xa83a3a, // 4 赭红
  0xe8856d, // 5 陶土橙
  0xffd166, // 6 麦金
  0x6fcf8e, // 7 草绿
  0x3f9e66, // 8 墨绿
  0x8fe3c7, // 9 薄荷
  0x9fd3ff, // 10 天青
  0xc9b6ff, // 11 薰衣草
  0xffb59e, // 12 蜜桃
] as const;

/** 可画色数量（不含纸底）：色号 1..BOARD_INK_COLORS */
export const BOARD_INK_COLORS = BOARD_PALETTE.length - 1;

/** 上行单包最多带多少格笔触：2 + 64×3 = 194 字节 */
export const BOARD_MAX_ENTRIES_UP = 64;
/** 下行单包最多带多少格增量：3 + 512×3 = 1539 字节 */
export const BOARD_MAX_ENTRIES_DOWN = 512;

/** 每玩家每秒可落笔格数（令牌桶稳态） */
export const BOARD_CELLS_PER_SECOND = 300;
/** 每玩家令牌桶容量（一次拖笔的最大突发） */
export const BOARD_BURST_CELLS = 600;
/** 服务端合并增量并广播的窗口 */
export const BOARD_FLUSH_MS = 200;

/** 快照 flags：bit0 = 跨天重建（客户端可播一次淡出） */
export const BOARD_FLAG_REBUILT = 1;

/** 画布坐标 → 格下标；越界返回 -1 */
export function boardIndexOf(x: number, y: number): number {
  if (x < 0 || y < 0 || x >= BOARD_WIDTH || y >= BOARD_HEIGHT) return -1;
  return y * BOARD_WIDTH + x;
}

/** 格下标 → 画布列；越界返回 -1 */
export function boardCellX(index: number): number {
  if (index < 0 || index >= BOARD_CELLS) return -1;
  return index % BOARD_WIDTH;
}

/** 格下标 → 画布行；越界返回 -1 */
export function boardCellY(index: number): number {
  if (index < 0 || index >= BOARD_CELLS) return -1;
  return (index / BOARD_WIDTH) | 0;
}

/** 色号钳制：非法值一律回落到纸底，服务端与客户端同一条尺子 */
export function normalizeBoardColor(color: number): number {
  return Number.isFinite(color) && color >= 1 && color <= BOARD_INK_COLORS ? color | 0 : 0;
}

/** 4bit 双格打包：偶数下标写低半字节，奇数下标写高半字节 */
export function packBoardCells(cells: Uint8Array, out: Uint8Array): boolean {
  if (cells.length !== BOARD_CELLS || out.length !== BOARD_BYTES) return false;
  let at = 0;
  for (let i = 0; i < BOARD_CELLS; i += 2) {
    out[at] = (cells[i]! & 0x0f) | ((cells[i + 1]! & 0x0f) << 4);
    at += 1;
  }
  return true;
}

/** 4bit 解包：长度不符返回 false；越界色号按纸底处理 */
export function unpackBoardCells(bytes: Uint8Array, out: Uint8Array): boolean {
  if (bytes.length !== BOARD_BYTES || out.length !== BOARD_CELLS) return false;
  let at = 0;
  for (let i = 0; i < BOARD_CELLS; i += 2) {
    const byte = bytes[at]!;
    out[i] = byte & 0x0f;
    out[i + 1] = (byte >> 4) & 0x0f;
    at += 1;
  }
  return true;
}

/**
 * 调色板 RGBA 查表（13 × 4 字节）。
 *
 * 首字节是 alpha：纸底也给不透明值，世界内的画纸本身就是奶油底。
 * 客户端 `OffscreenCanvas` 逐格写 ImageData 时直接用这张表，避免每格三次位运算。
 */
export const BOARD_PALETTE_RGBA: Uint8Array = (() => {
  const table = new Uint8Array(BOARD_PALETTE.length * 4);
  for (let i = 0; i < BOARD_PALETTE.length; i += 1) {
    const color = BOARD_PALETTE[i]!;
    table[i * 4] = (color >> 16) & 0xff;
    table[i * 4 + 1] = (color >> 8) & 0xff;
    table[i * 4 + 2] = color & 0xff;
    table[i * 4 + 3] = 0xff;
  }
  return table;
})();

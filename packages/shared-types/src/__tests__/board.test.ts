import { describe, expect, it } from 'vitest';
import {
  BOARD_BYTES,
  BOARD_CELLS,
  BOARD_HEIGHT,
  BOARD_INK_COLORS,
  BOARD_MAX_ENTRIES_DOWN,
  BOARD_MAX_ENTRIES_UP,
  BOARD_PALETTE,
  BOARD_WIDTH,
  boardCellX,
  boardCellY,
  boardIndexOf,
  normalizeBoardColor,
  packBoardCells,
  unpackBoardCells,
} from '../board';
import {
  decodeBoardCleared,
  decodeBoardDelta,
  decodeBoardPaint,
  decodeBoardSnapshot,
  encodeBoardCleared,
  encodeBoardDeltaInto,
  encodeBoardPaint,
  encodeBoardRequest,
  encodeBoardSnapshotInto,
} from '../protocol';
import { ByteWriter } from '../protocol';
import { OpCode } from '../types';

describe('今日画板 · 共享契约', () => {
  it('画布规格是 96×64、4bit 打包后正好 3072 字节', () => {
    expect(BOARD_WIDTH).toBe(96);
    expect(BOARD_HEIGHT).toBe(64);
    expect(BOARD_CELLS).toBe(6144);
    expect(BOARD_BYTES).toBe(3072);
    // 4bit 只能装 16 个色号，调色板必须留在半字节里
    expect(BOARD_PALETTE.length).toBeLessThanOrEqual(16);
    expect(BOARD_PALETTE.length - 1).toBe(BOARD_INK_COLORS);
  });

  it('调色板不含纯黑与中性灰，纸底是奶油色', () => {
    for (const color of BOARD_PALETTE) {
      expect(color).not.toBe(0x000000);
      const r = (color >> 16) & 0xff;
      const g = (color >> 8) & 0xff;
      const b = color & 0xff;
      expect(r === g && g === b).toBe(false);
    }
    expect(BOARD_PALETTE[0]).toBe(0xfff6e0);
  });

  it('坐标与格下标互逆，越界回落 -1', () => {
    expect(boardIndexOf(0, 0)).toBe(0);
    expect(boardIndexOf(95, 63)).toBe(BOARD_CELLS - 1);
    expect(boardIndexOf(96, 0)).toBe(-1);
    expect(boardIndexOf(0, -1)).toBe(-1);
    for (const index of [0, 1, 95, 96, 3071, BOARD_CELLS - 1]) {
      expect(boardIndexOf(boardCellX(index), boardCellY(index))).toBe(index);
    }
    expect(boardCellX(BOARD_CELLS)).toBe(-1);
  });

  it('色号钳制：越界与小数一律回落到纸底', () => {
    expect(normalizeBoardColor(0)).toBe(0);
    expect(normalizeBoardColor(1)).toBe(1);
    expect(normalizeBoardColor(BOARD_INK_COLORS)).toBe(BOARD_INK_COLORS);
    expect(normalizeBoardColor(BOARD_INK_COLORS + 1)).toBe(0);
    expect(normalizeBoardColor(Number.NaN)).toBe(0);
    expect(normalizeBoardColor(3.9)).toBe(3);
  });

  it('4bit 打包往返：奇偶格各占高低半字节', () => {
    const cells = new Uint8Array(BOARD_CELLS);
    for (let i = 0; i < BOARD_CELLS; i += 1) cells[i] = (i % 13) as number;
    const packed = new Uint8Array(BOARD_BYTES);
    expect(packBoardCells(cells, packed)).toBe(true);
    expect(packed[0]).toBe(((cells[0]! & 0x0f) | (cells[1]! << 4)) & 0xff);
    const back = new Uint8Array(BOARD_CELLS);
    expect(unpackBoardCells(packed, back)).toBe(true);
    expect(back).toEqual(cells);
    // 长度不符时拒绝，不做截断修补
    expect(packBoardCells(cells, new Uint8Array(4))).toBe(false);
    expect(unpackBoardCells(new Uint8Array(4), back)).toBe(false);
  });

  it('全量快照往返：3072 字节位图 + 日期键 + 尺寸', () => {
    const cells = new Uint8Array(BOARD_CELLS);
    cells[0] = 1;
    cells[1] = 12;
    cells[BOARD_CELLS - 1] = 7;
    const writer = new ByteWriter(64);
    encodeBoardSnapshotInto(writer, {
      dayKey: '2026-11-30',
      paletteVersion: 1,
      rebuilt: true,
      width: BOARD_WIDTH,
      height: BOARD_HEIGHT,
      cells,
    });
    const packet = writer.finish();
    // op + flags + dayLen + 10 + paletteVer + w + h + 3072
    expect(packet.byteLength).toBe(1 + 1 + 1 + 10 + 3 + BOARD_BYTES);
    const decoded = decodeBoardSnapshot(packet);
    expect(decoded).toBeDefined();
    expect(decoded!.dayKey).toBe('2026-11-30');
    expect(decoded!.rebuilt).toBe(true);
    expect(decoded!.width).toBe(BOARD_WIDTH);
    expect(decoded!.height).toBe(BOARD_HEIGHT);
    expect(decoded!.cells).toEqual(cells);
  });

  it('快照拒绝截断包与错误尺寸', () => {
    expect(decodeBoardSnapshot(new Uint8Array(0))).toBeUndefined();
    const writer = new ByteWriter(64);
    encodeBoardSnapshotInto(writer, {
      dayKey: '2026-11-30',
      paletteVersion: 1,
      rebuilt: false,
      width: BOARD_WIDTH,
      height: BOARD_HEIGHT,
      cells: new Uint8Array(BOARD_CELLS),
    });
    const packet = writer.finish();
    expect(decodeBoardSnapshot(packet.subarray(0, packet.byteLength - 1))).toBeUndefined();
    // 改宽高：客户端只认 96×64，其他尺寸按「不认识的画板」丢弃
    const wrong = packet.slice();
    wrong[1 + 1 + 1 + 10] = 1;
    wrong[1 + 1 + 1 + 10 + 1] = 64;
    wrong[1 + 1 + 1 + 10 + 2] = 96;
    expect(decodeBoardSnapshot(wrong)).toBeUndefined();
  });

  it('上行落笔：数量与长度互相自洽才能解出', () => {
    const indices = new Uint16Array([0, 1, BOARD_CELLS - 1]);
    const colors = new Uint8Array([1, 12, 7]);
    const packet = encodeBoardPaint(indices, colors, 3);
    expect(packet[0]).toBe(OpCode.C2S_BOARD_PAINT);
    expect(packet.byteLength).toBe(2 + 3 * 3);
    const decoded = decodeBoardPaint(packet);
    expect(decoded).toBeDefined();
    expect(decoded!.count).toBe(3);
    expect(Array.from(decoded!.indices)).toEqual([0, 1, BOARD_CELLS - 1]);
    expect(Array.from(decoded!.colors)).toEqual([1, 12, 7]);
    // 截断一个字节 → 长度与 count 不符
    expect(decodeBoardPaint(packet.subarray(0, packet.byteLength - 1))).toBeUndefined();
    // count = 0 是非法包（调用方不该发空包）
    expect(decodeBoardPaint(Uint8Array.of(OpCode.C2S_BOARD_PAINT, 0))).toBeUndefined();
    // 超过上行上限
    expect(decodeBoardPaint(Uint8Array.of(OpCode.C2S_BOARD_PAINT, BOARD_MAX_ENTRIES_UP + 1))).toBeUndefined();
  });

  it('上行落笔超过上限时按上限截断，不写出畸形长度', () => {
    const indices = new Uint16Array(BOARD_MAX_ENTRIES_UP + 40);
    const colors = new Uint8Array(BOARD_MAX_ENTRIES_UP + 40).fill(3);
    const packet = encodeBoardPaint(indices, colors, indices.length);
    const decoded = decodeBoardPaint(packet);
    expect(decoded!.count).toBe(BOARD_MAX_ENTRIES_UP);
    expect(packet.byteLength).toBe(2 + BOARD_MAX_ENTRIES_UP * 3);
  });

  it('下行增量：u16 计数与 512 条上限', () => {
    const count = 300;
    const indices = new Uint16Array(BOARD_MAX_ENTRIES_DOWN);
    const colors = new Uint8Array(BOARD_MAX_ENTRIES_DOWN);
    for (let i = 0; i < count; i += 1) {
      indices[i] = i * 7;
      colors[i] = (i % BOARD_INK_COLORS) + 1;
    }
    const writer = new ByteWriter(16);
    encodeBoardDeltaInto(writer, indices, colors, count);
    const packet = writer.finish();
    expect(packet.byteLength).toBe(3 + count * 3);
    const decoded = decodeBoardDelta(packet);
    expect(decoded!.count).toBe(count);
    expect(decoded!.indices[count - 1]).toBe((count - 1) * 7);
    expect(decodeBoardDelta(packet.subarray(0, packet.byteLength - 1))).toBeUndefined();
  });

  it('跨天清空与全量请求的定长包', () => {
    expect(Array.from(encodeBoardRequest())).toEqual([OpCode.C2S_BOARD_REQUEST]);
    const cleared = encodeBoardCleared('2026-12-01');
    expect(cleared[0]).toBe(OpCode.S2C_BOARD_CLEARED);
    expect(decodeBoardCleared(cleared)).toBe('2026-12-01');
    expect(decodeBoardCleared(Uint8Array.of(OpCode.S2C_BOARD_CLEARED, 20, 1))).toBeUndefined();
  });
});

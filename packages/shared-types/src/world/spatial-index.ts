/**
 * 静态世界空间索引（Zero-GC CSR 分桶网格）：
 * - `PointGrid`: 128px 固定栅格（座椅 / 交互设施），无重叠分桶、无链表、查询零分配；
 * - `RectGrid`: 256px 固定栅格（世界区域），按原始顺序写入 CSR 并带整型 stamp 去重。
 *
 * 严格保持零 DOM / Node / Pixi 依赖，供 shared-types、game-server 与 web Worker 共用。
 */

import { WORLD_HEIGHT, WORLD_WIDTH } from '../constants';

export interface SpatialBounds {
  readonly minX?: number;
  readonly minY?: number;
  readonly maxX?: number;
  readonly maxY?: number;
}

export interface GridPoint {
  readonly x: number;
  readonly y: number;
}

export interface GridRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

function clampInt(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export class PointGrid<T> {
  readonly cellSize: number;
  readonly originX: number;
  readonly originY: number;
  readonly cols: number;
  readonly rows: number;
  private readonly cellStart: Uint32Array;
  private readonly sortedItems: T[];
  private readonly sortedX: Float32Array;
  private readonly sortedY: Float32Array;

  constructor(
    items: readonly T[],
    getPos: (item: T) => GridPoint,
    cellSize = 128,
    bounds: SpatialBounds = {},
  ) {
    this.cellSize = Math.max(1, cellSize);
    this.originX = bounds.minX ?? 0;
    this.originY = bounds.minY ?? 0;
    const maxX = bounds.maxX ?? WORLD_WIDTH;
    const maxY = bounds.maxY ?? WORLD_HEIGHT;
    this.cols = Math.max(1, Math.ceil((maxX - this.originX) / this.cellSize));
    this.rows = Math.max(1, Math.ceil((maxY - this.originY) / this.cellSize));

    const cellCount = this.cols * this.rows;
    const counts = new Uint32Array(cellCount);
    const n = items.length;
    const itemCell = new Uint32Array(n);
    const itemX = new Float32Array(n);
    const itemY = new Float32Array(n);

    for (let i = 0; i < n; i += 1) {
      const pos = getPos(items[i]!);
      const cx = clampInt(Math.floor((pos.x - this.originX) / this.cellSize), 0, this.cols - 1);
      const cy = clampInt(Math.floor((pos.y - this.originY) / this.cellSize), 0, this.rows - 1);
      const cell = cy * this.cols + cx;
      itemCell[i] = cell;
      itemX[i] = pos.x;
      itemY[i] = pos.y;
      counts[cell]! += 1;
    }

    this.cellStart = new Uint32Array(cellCount + 1);
    let offset = 0;
    for (let c = 0; c < cellCount; c += 1) {
      this.cellStart[c] = offset;
      offset += counts[c]!;
    }
    this.cellStart[cellCount] = offset;

    const writePos = new Uint32Array(this.cellStart);
    this.sortedItems = new Array<T>(n);
    this.sortedX = new Float32Array(n);
    this.sortedY = new Float32Array(n);

    for (let i = 0; i < n; i += 1) {
      const cell = itemCell[i]!;
      const dst = writePos[cell]!;
      writePos[cell] = dst + 1;
      this.sortedItems[dst] = items[i]!;
      this.sortedX[dst] = itemX[i]!;
      this.sortedY[dst] = itemY[i]!;
    }
  }

  get size(): number {
    return this.sortedItems.length;
  }

  /**
   * 半径查询：遍历命中的栅格并筛选真实圆距离内的元素。
   * 支持传参 `ctx` + 静态回调函数以实现真正零闭包分配。
   */
  queryRadius<C = undefined>(
    cxWorld: number,
    cyWorld: number,
    radius: number,
    visitor: (item: T, distSq: number, ctx: C) => void,
    ctx?: C,
  ): void {
    if (!Number.isFinite(cxWorld) || !Number.isFinite(cyWorld) || !Number.isFinite(radius) || radius < 0) {
      return;
    }
    const rSq = radius * radius;
    const fromX = clampInt(Math.floor((cxWorld - radius - this.originX) / this.cellSize), 0, this.cols - 1);
    const toX = clampInt(Math.floor((cxWorld + radius - this.originX) / this.cellSize), 0, this.cols - 1);
    const fromY = clampInt(Math.floor((cyWorld - radius - this.originY) / this.cellSize), 0, this.rows - 1);
    const toY = clampInt(Math.floor((cyWorld + radius - this.originY) / this.cellSize), 0, this.rows - 1);

    for (let cy = fromY; cy <= toY; cy += 1) {
      const rowOffset = cy * this.cols;
      for (let cx = fromX; cx <= toX; cx += 1) {
        const cell = rowOffset + cx;
        const start = this.cellStart[cell]!;
        const end = this.cellStart[cell + 1]!;
        for (let k = start; k < end; k += 1) {
          const dx = this.sortedX[k]! - cxWorld;
          const dy = this.sortedY[k]! - cyWorld;
          const distSq = dx * dx + dy * dy;
          if (distSq <= rSq) {
            visitor(this.sortedItems[k]!, distSq, ctx as C);
          }
        }
      }
    }
  }
}

export class RectGrid<T> {
  readonly cellSize: number;
  readonly originX: number;
  readonly originY: number;
  readonly cols: number;
  readonly rows: number;
  private readonly items: readonly T[];
  private readonly cellStart: Uint32Array;
  private readonly cellItemIndices: Uint32Array;
  private readonly stamps: Uint32Array;
  private stamp = 0;

  constructor(
    items: readonly T[],
    getRect: (item: T) => GridRect,
    cellSize = 256,
    bounds: SpatialBounds = {},
  ) {
    this.cellSize = Math.max(1, cellSize);
    this.originX = bounds.minX ?? 0;
    this.originY = bounds.minY ?? 0;
    const maxX = bounds.maxX ?? WORLD_WIDTH;
    const maxY = bounds.maxY ?? WORLD_HEIGHT;
    this.cols = Math.max(1, Math.ceil((maxX - this.originX) / this.cellSize));
    this.rows = Math.max(1, Math.ceil((maxY - this.originY) / this.cellSize));
    this.items = items;

    const cellCount = this.cols * this.rows;
    const counts = new Uint32Array(cellCount);
    const n = items.length;
    const fromXArr = new Uint16Array(n);
    const toXArr = new Uint16Array(n);
    const fromYArr = new Uint16Array(n);
    const toYArr = new Uint16Array(n);
    const valid = new Uint8Array(n);

    let totalEntries = 0;
    for (let i = 0; i < n; i += 1) {
      const r = getRect(items[i]!);
      if (r.w <= 0 || r.h <= 0) continue;
      valid[i] = 1;
      const fx = clampInt(Math.floor((r.x - this.originX) / this.cellSize), 0, this.cols - 1);
      const tx = clampInt(Math.floor((r.x + r.w - this.originX) / this.cellSize), 0, this.cols - 1);
      const fy = clampInt(Math.floor((r.y - this.originY) / this.cellSize), 0, this.rows - 1);
      const ty = clampInt(Math.floor((r.y + r.h - this.originY) / this.cellSize), 0, this.rows - 1);
      fromXArr[i] = fx;
      toXArr[i] = tx;
      fromYArr[i] = fy;
      toYArr[i] = ty;
      for (let cy = fy; cy <= ty; cy += 1) {
        const rowOffset = cy * this.cols;
        for (let cx = fx; cx <= tx; cx += 1) {
          counts[rowOffset + cx]! += 1;
          totalEntries += 1;
        }
      }
    }

    this.cellStart = new Uint32Array(cellCount + 1);
    let offset = 0;
    for (let c = 0; c < cellCount; c += 1) {
      this.cellStart[c] = offset;
      offset += counts[c]!;
    }
    this.cellStart[cellCount] = offset;

    const writePos = new Uint32Array(this.cellStart);
    this.cellItemIndices = new Uint32Array(totalEntries);
    // 外层按 i = 0..n-1 插入，所以每个桶内元素自然保留原数组优先级顺序
    for (let i = 0; i < n; i += 1) {
      if (valid[i] === 0) continue;
      const fx = fromXArr[i]!;
      const tx = toXArr[i]!;
      const fy = fromYArr[i]!;
      const ty = toYArr[i]!;
      for (let cy = fy; cy <= ty; cy += 1) {
        const rowOffset = cy * this.cols;
        for (let cx = fx; cx <= tx; cx += 1) {
          const cell = rowOffset + cx;
          const dst = writePos[cell]!;
          writePos[cell] = dst + 1;
          this.cellItemIndices[dst] = i;
        }
      }
    }

    this.stamps = new Uint32Array(n);
  }

  get size(): number {
    return this.items.length;
  }

  /**
   * 单点所在格查询：因为单点只命中 1 个单元格，无需去重，且桶内顺序严格等于原始数组顺序。
   * visitor 返回 true 可提前终止后续遍历（例如按优先级命中第一个区域）。
   */
  queryPoint<C = undefined>(
    x: number,
    y: number,
    visitor: (item: T, index: number, ctx: C) => boolean | void,
    ctx?: C,
  ): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const cx = Math.floor((x - this.originX) / this.cellSize);
    const cy = Math.floor((y - this.originY) / this.cellSize);
    if (cx < 0 || cx >= this.cols || cy < 0 || cy >= this.rows) return;
    const cell = cy * this.cols + cx;
    const start = this.cellStart[cell]!;
    const end = this.cellStart[cell + 1]!;
    for (let k = start; k < end; k += 1) {
      const idx = this.cellItemIndices[k]!;
      if (visitor(this.items[idx]!, idx, ctx as C) === true) return;
    }
  }

  /** 矩形范围查询（带整型 stamp 去重，Zero-GC） */
  queryRect<C = undefined>(
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    visitor: (item: T, index: number, ctx: C) => void,
    ctx?: C,
  ): void {
    if (!Number.isFinite(minX) || !Number.isFinite(minY) || !Number.isFinite(maxX) || !Number.isFinite(maxY)) {
      return;
    }
    this.stamp += 1;
    if (this.stamp >= 0xfffffffe) {
      this.stamps.fill(0);
      this.stamp = 1;
    }
    const stamp = this.stamp;

    const fromX = clampInt(Math.floor((minX - this.originX) / this.cellSize), 0, this.cols - 1);
    const toX = clampInt(Math.floor((maxX - this.originX) / this.cellSize), 0, this.cols - 1);
    const fromY = clampInt(Math.floor((minY - this.originY) / this.cellSize), 0, this.rows - 1);
    const toY = clampInt(Math.floor((maxY - this.originY) / this.cellSize), 0, this.rows - 1);

    for (let cy = fromY; cy <= toY; cy += 1) {
      const rowOffset = cy * this.cols;
      for (let cx = fromX; cx <= toX; cx += 1) {
        const cell = rowOffset + cx;
        const start = this.cellStart[cell]!;
        const end = this.cellStart[cell + 1]!;
        for (let k = start; k < end; k += 1) {
          const idx = this.cellItemIndices[k]!;
          if (this.stamps[idx] === stamp) continue;
          this.stamps[idx] = stamp;
          visitor(this.items[idx]!, idx, ctx as C);
        }
      }
    }
  }
}

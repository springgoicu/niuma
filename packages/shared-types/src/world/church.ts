/**
 * 教堂：主地图企业区东北角的哥特圣殿 + 独立室内中殿（`INDOOR_SCENES.church`，960×620）。
 *
 * 坐标唯一真相：绘制（`church-view.ts` / `exterior-buildings.ts`）与碰撞（`layout.ts`）
 * 都从这里取，不在渲染层另写 offset。
 *
 * 空间序列（从南门向北）：
 *   门垫 → 中央通道（宽 140，两侧各 4 排长椅、每排 5 个坐点）→ 三级台阶 → 鎏金祭坛与背光。
 * 两列束柱贴侧廊（x 偏移 150 / 810），把中殿压成「高而窄」的纵深感。
 *
 * 纯数据 + 纯函数，严禁引入 Pixi / React / DOM / Node API。
 */

import { roomWallsClosed, type SolidRect } from './campus';
import type { WorldRect } from './geometry';
import { EXTERIOR_BUILDINGS, INDOOR_SCENES } from './interiors';

/** 主地图教堂建筑外框（300×252，高于企业大楼的 268×192） */
export const CHURCH_EXTERIOR_RECT: WorldRect = EXTERIOR_BUILDINGS.church.rect;

/** 室内中殿可走区（含四面 10px 墙体） */
export const CHURCH_RECT: WorldRect = INDOOR_SCENES.church.rect;

/** 主地图南门前石阶铺装（紧接建筑南缘，接企业前庭支路） */
export const CHURCH_ACCESS_PAVING: WorldRect = {
  x: EXTERIOR_BUILDINGS.church.doorTrigger.x - 24,
  y: CHURCH_EXTERIOR_RECT.y + CHURCH_EXTERIOR_RECT.h,
  w: 112,
  h: 72,
};

/* ------------------------------------------------------------------ *
 * 北端圣所：三级台阶 + 鎏金祭坛
 * ------------------------------------------------------------------ */

/** 三级台阶区（南低北高，均可走；只有祭坛台面有碰撞） */
export const CHURCH_STEPS: ReadonlyArray<WorldRect> = [
  { x: CHURCH_RECT.x + 280, y: CHURCH_RECT.y + 124, w: 400, h: 34 },
  { x: CHURCH_RECT.x + 280, y: CHURCH_RECT.y + 90, w: 400, h: 34 },
  { x: CHURCH_RECT.x + 280, y: CHURCH_RECT.y + 56, w: 400, h: 34 },
];

/** 最高一级平台上的祭坛台面（桌面级碰撞，玩家不可穿过） */
export const CHURCH_ALTAR: WorldRect = {
  x: CHURCH_RECT.x + 340,
  y: CHURCH_RECT.y + 46,
  w: 280,
  h: 44,
};

/** 祭坛背光圆心（鎏金光晕的烘焙锚点） */
export const CHURCH_SANCTUARY_LIGHT = {
  x: CHURCH_RECT.x + 480,
  y: CHURCH_RECT.y + 68,
} as const;

/* ------------------------------------------------------------------ *
 * 中殿：两列束柱 + 八把长椅（4 排 × 2 列，每把 5 个坐点）
 * ------------------------------------------------------------------ */

/** 两列束柱中心 x（贴侧廊，把中殿压窄） */
export const CHURCH_NAVE_COLUMN_XS: readonly [number, number] = [
  CHURCH_RECT.x + 150,
  CHURCH_RECT.x + 810,
];

/** 每列四根束柱中心 y */
export const CHURCH_NAVE_COLUMN_YS: readonly number[] = [
  CHURCH_RECT.y + 240,
  CHURCH_RECT.y + 320,
  CHURCH_RECT.y + 400,
  CHURCH_RECT.y + 480,
];

/** 束柱柱身宽（碰撞与绘制共用） */
export const CHURCH_COLUMN_SIZE = 28;

/** 一把长椅：俯视脚印 + 整排坐点（朝北面向祭坛） */
export interface ChurchPewSpec {
  /** 长椅俯视脚印（座面 + 靠背） */
  readonly rect: WorldRect;
  /** 坐点（朝北，靠背在座位正南 8px 处；整排均匀铺满椅面，椅面任意一处都坐得下） */
  readonly seats: ReadonlyArray<{ readonly x: number; readonly y: number }>;
}

/**
 * 四排长椅的 y 偏移：排距 60、椅深 26，排间留 34px 净空，
 * 玩家（半径 9）能从中央通道横向走进任意一排，也能在排间穿行而不卡住。
 */
const PEW_ROWS: readonly number[] = [300, 360, 420, 480];
const PEW_WIDTH = 200;
const PEW_DEPTH = 26;
/** 左排 / 右排长椅左缘相对 `CHURCH_RECT.x` 的偏移 */
const PEW_LEFT_XS: readonly [number, number] = [210, 550];
/**
 * 长椅内的坐点偏移：5 个坐点按 39px 等距铺满 200px 椅面。
 *
 * 入座走 `findNearestSeat`（`SIT_RANGE = 22`）：相邻坐点间距 39 ≤ 2×22 才能让两个入座圆
 * 相交，首末坐点又各自距椅面两端 22px，覆盖区间正好是 0..200——站在椅面任意一处按 Z
 * 都能吸附到最近坐点，不必像旧口径（2 个坐点、座距 80，中间 36px 死区）那样先找准位置。
 */
const PEW_SEAT_OFFSETS: readonly number[] = [22, 61, 100, 139, 178];

export const CHURCH_PEWS: ReadonlyArray<ChurchPewSpec> = PEW_ROWS.flatMap((rowY) =>
  PEW_LEFT_XS.map((leftX) => {
    const left = CHURCH_RECT.x + leftX;
    return {
      rect: { x: left, y: CHURCH_RECT.y + rowY - 6, w: PEW_WIDTH, h: PEW_DEPTH },
      seats: PEW_SEAT_OFFSETS.map((offset) => ({ x: left + offset, y: CHURCH_RECT.y + rowY })),
    };
  }),
);

/** 中央通道左右边界（长椅区之间 140px 宽的主通道） */
export const CHURCH_AISLE = {
  left: CHURCH_RECT.x + 410,
  right: CHURCH_RECT.x + 550,
} as const;

/* ------------------------------------------------------------------ *
 * 陈设：管风琴 / 洗礼池 / 烛台
 * ------------------------------------------------------------------ */

/** 东北角管风琴（贴东墙，琴箱落地有碰撞） */
export const CHURCH_ORGAN: WorldRect = {
  x: CHURCH_RECT.x + 800,
  y: CHURCH_RECT.y + 40,
  w: 120,
  h: 130,
};

/** 西南侧廊洗礼池中心（八角石盆，落地有碰撞） */
export const CHURCH_FONT = {
  x: CHURCH_RECT.x + 150,
  y: CHURCH_RECT.y + 560,
} as const;

/** 洗礼池碰撞半径（八边形近似取外接半径） */
export const CHURCH_FONT_RADIUS = 24;

/** 铜制七枝烛台：沿两列束柱南侧各一，共 8 座 */
export const CHURCH_CANDELABRA: ReadonlyArray<{ readonly x: number; readonly y: number }> =
  CHURCH_NAVE_COLUMN_XS.flatMap((columnX) =>
    CHURCH_NAVE_COLUMN_YS.map((columnY) => ({ x: columnX + 26, y: columnY + 34 })),
  );

/** 高侧窗（彩色玻璃）在两侧墙上的 y 区间，供地面光斑与墙面彩窗共用 */
export const CHURCH_CLERESTORY_YS: readonly number[] = [
  CHURCH_RECT.y + 210,
  CHURCH_RECT.y + 300,
  CHURCH_RECT.y + 390,
  CHURCH_RECT.y + 480,
];

/** 西端玫瑰窗圆心（南墙上方的圆形彩窗，地面光斑由它投下） */
export const CHURCH_ROSE_WINDOW = {
  x: CHURCH_RECT.x + 480,
  y: CHURCH_RECT.y + 590,
} as const;

/* ------------------------------------------------------------------ *
 * 碰撞
 * ------------------------------------------------------------------ */

/** 中殿四面围墙 */
export const CHURCH_FENCE_SOLIDS: ReadonlyArray<SolidRect> = roomWallsClosed(CHURCH_RECT);

/** 束柱落地碰撞（每根 28×28） */
export const CHURCH_COLUMN_SOLIDS: ReadonlyArray<SolidRect> = CHURCH_NAVE_COLUMN_XS.flatMap(
  (columnX) =>
    CHURCH_NAVE_COLUMN_YS.map((columnY) => ({
      kind: 'prop' as const,
      x: columnX - CHURCH_COLUMN_SIZE / 2,
      y: columnY - CHURCH_COLUMN_SIZE / 2,
      w: CHURCH_COLUMN_SIZE,
      h: CHURCH_COLUMN_SIZE,
    })),
);

/** 长椅靠背窄条：只拦背面，正面与两侧畅通可入座 */
export const CHURCH_PEW_SOLIDS: ReadonlyArray<SolidRect> = CHURCH_PEWS.map((pew) => ({
  kind: 'prop' as const,
  x: pew.rect.x + 4,
  y: pew.rect.y + 18,
  w: pew.rect.w - 8,
  h: 8,
}));

/** 洗礼池八角底座碰撞 */
export const CHURCH_FONT_SOLIDS: ReadonlyArray<SolidRect> = [
  {
    kind: 'prop',
    x: CHURCH_FONT.x - 20,
    y: CHURCH_FONT.y - 14,
    w: 40,
    h: 28,
  },
];

/** 全程碰撞汇总 */
export const CHURCH_SOLIDS: ReadonlyArray<SolidRect> = [
  ...CHURCH_FENCE_SOLIDS,
  {
    // 祭坛台面：桌面级硬障碍，玩家不可登上圣坛
    kind: 'desk',
    x: CHURCH_ALTAR.x,
    y: CHURCH_ALTAR.y,
    w: CHURCH_ALTAR.w,
    h: CHURCH_ALTAR.h,
  },
  {
    kind: 'prop',
    x: CHURCH_ORGAN.x,
    y: CHURCH_ORGAN.y + 24,
    w: CHURCH_ORGAN.w,
    h: CHURCH_ORGAN.h - 24,
  },
  ...CHURCH_COLUMN_SOLIDS,
  ...CHURCH_PEW_SOLIDS,
  ...CHURCH_FONT_SOLIDS,
];

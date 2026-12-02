/**
 * 夜店：主地图服务区北翼的霓虹夜总会 + 独立室内赛博舞厅（`INDOOR_SCENES.nightclub`，960×620）。
 *
 * 坐标唯一真相：绘制（`nightclub-view.ts` / `exterior-buildings.ts`）与碰撞（`layout.ts`）
 * 都从这里取，不在渲染层另写 offset。
 *
 * 空间序列（从南门向北）：
 *   霓虹出口垫 → 中央发光迪斯科舞池（416×256，全场无硬碰撞体，留足蹦迪与互动空间）
 *   → 三级霓虹舞台台阶 → 发光 DJ 台与双线阵低音炮音箱塔 → 北墙 16 段 LED 频谱大屏。
 * 东西两侧分布天鹅绒 VIP 卡座与发光吧台高脚凳。
 *
 * 纯数据 + 纯函数，严禁引入 Pixi / React / DOM / Node API。
 */

import { DIRECTION, type Direction } from '../constants';
import { roomWallsClosed, type SolidRect } from './campus';
import { rectContains, type WorldRect } from './geometry';
import { EXTERIOR_BUILDINGS, INDOOR_SCENES } from './interiors';

/** 主地图夜店建筑外框（296×188） */
export const NIGHTCLUB_EXTERIOR_RECT: WorldRect = EXTERIOR_BUILDINGS.nightclub.rect;

/** 室内夜店大厅可走区（含四面 10px 墙体） */
export const NIGHTCLUB_RECT: WorldRect = INDOOR_SCENES.nightclub.rect;

/** 主地图南门前霓虹星光前庭铺装（紧接建筑南缘，接东主干道北延支路） */
export const NIGHTCLUB_ACCESS_PAVING: WorldRect = {
  x: 4632,
  y: 3448,
  w: 112,
  h: 68,
};

/* ------------------------------------------------------------------ *
 * 北端舞台：三级霓虹台阶 + 发光 DJ 台 + 双线阵低音炮音箱塔
 * ------------------------------------------------------------------ */

/** 三级舞台台阶区（南低北高，均可走；只有 DJ 台与音箱塔有碰撞） */
export const NIGHTCLUB_STAGE_STEPS: ReadonlyArray<WorldRect> = [
  { x: NIGHTCLUB_RECT.x + 250, y: NIGHTCLUB_RECT.y + 150, w: 460, h: 22 },
  { x: NIGHTCLUB_RECT.x + 260, y: NIGHTCLUB_RECT.y + 128, w: 440, h: 22 },
  { x: NIGHTCLUB_RECT.x + 270, y: NIGHTCLUB_RECT.y + 106, w: 420, h: 22 },
];

/** 舞台中央 DJ 台（桌面级硬碰撞，阻断跨台隔空入座） */
export const NIGHTCLUB_DJ_BOOTH: WorldRect = {
  x: NIGHTCLUB_RECT.x + 350,
  y: NIGHTCLUB_RECT.y + 96,
  w: 260,
  h: 42,
};

/** 左右双线阵巨型低音炮音箱塔（落地硬碰撞） */
export const NIGHTCLUB_SPEAKERS: ReadonlyArray<WorldRect> = [
  { x: NIGHTCLUB_RECT.x + 188, y: NIGHTCLUB_RECT.y + 84, w: 52, h: 56 },
  { x: NIGHTCLUB_RECT.x + 720, y: NIGHTCLUB_RECT.y + 84, w: 52, h: 56 },
];

/** DJ 台焦点光锚点 */
export const NIGHTCLUB_STAGE_LIGHT = {
  x: NIGHTCLUB_RECT.x + 480,
  y: NIGHTCLUB_RECT.y + 110,
} as const;

/* ------------------------------------------------------------------ *
 * 中央舞池：13×8 格发光霓虹棋盘舞池 + 顶部镜面迪斯科灯球
 * ------------------------------------------------------------------ */

export const NIGHTCLUB_DANCE_FLOOR: WorldRect = {
  x: NIGHTCLUB_RECT.x + 272,
  y: NIGHTCLUB_RECT.y + 228,
  w: 416,
  h: 256,
};

/** 中央迪斯科灯球与地面光斑基准圆心 */
export const NIGHTCLUB_DISCO_BALL = {
  x: NIGHTCLUB_RECT.x + 480,
  y: NIGHTCLUB_RECT.y + 356,
} as const;

/**
 * 驻场舞娘的固定站位：服务端生成「只能在夜店活动」的 NPC 时唯一取点处。
 *
 * 四条全部落在发光舞池内（该区域零硬碰撞），横向避开南门中轴的主通行带，
 * 朝向朝南 / 朝内，看起来是围着舞池跳，而不是堵在门口迎宾。
 */
export const NIGHTCLUB_DANCER_SPOTS: ReadonlyArray<{
  readonly x: number;
  readonly y: number;
  readonly direction: Direction;
}> = [
  { x: NIGHTCLUB_RECT.x + 380, y: NIGHTCLUB_RECT.y + 306, direction: DIRECTION.Down },
  { x: NIGHTCLUB_RECT.x + 580, y: NIGHTCLUB_RECT.y + 306, direction: DIRECTION.Down },
  { x: NIGHTCLUB_RECT.x + 400, y: NIGHTCLUB_RECT.y + 410, direction: DIRECTION.Right },
  { x: NIGHTCLUB_RECT.x + 560, y: NIGHTCLUB_RECT.y + 410, direction: DIRECTION.Left },
];

/* ------------------------------------------------------------------ *
 * 东西两侧陈设：天鹅绒霓虹 VIP 卡座 + 东墙调酒吧台
 * ------------------------------------------------------------------ */

/** 东侧赛博调酒吧台（台面硬碰撞） */
export const NIGHTCLUB_BAR_COUNTER: WorldRect = {
  x: NIGHTCLUB_RECT.x + 756,
  y: NIGHTCLUB_RECT.y + 260,
  w: 144,
  h: 38,
};

export interface NightclubVipSofaSpec {
  readonly x: number;
  readonly seatY: number;
  readonly group: string;
  readonly seats: ReadonlyArray<{ readonly x: number; readonly y: number }>;
}

/** 3 张双人天鹅绒 VIP 卡座（西侧两张、东南一张），统一朝南且设背靠碰撞防背穿 */
export const NIGHTCLUB_VIP_SOFAS: ReadonlyArray<NightclubVipSofaSpec> = [
  {
    x: NIGHTCLUB_RECT.x + 120,
    seatY: NIGHTCLUB_RECT.y + 256,
    group: 'nightclub-vip-1',
    seats: [
      { x: NIGHTCLUB_RECT.x + 120 - 16, y: NIGHTCLUB_RECT.y + 256 },
      { x: NIGHTCLUB_RECT.x + 120 + 16, y: NIGHTCLUB_RECT.y + 256 },
    ],
  },
  {
    x: NIGHTCLUB_RECT.x + 120,
    seatY: NIGHTCLUB_RECT.y + 396,
    group: 'nightclub-vip-2',
    seats: [
      { x: NIGHTCLUB_RECT.x + 120 - 16, y: NIGHTCLUB_RECT.y + 396 },
      { x: NIGHTCLUB_RECT.x + 120 + 16, y: NIGHTCLUB_RECT.y + 396 },
    ],
  },
  {
    x: NIGHTCLUB_RECT.x + 828,
    seatY: NIGHTCLUB_RECT.y + 436,
    group: 'nightclub-vip-3',
    seats: [
      { x: NIGHTCLUB_RECT.x + 828 - 16, y: NIGHTCLUB_RECT.y + 436 },
      { x: NIGHTCLUB_RECT.x + 828 + 16, y: NIGHTCLUB_RECT.y + 436 },
    ],
  },
];

/** 东侧吧台前 3 把发光高脚凳 */
export const NIGHTCLUB_BAR_STOOLS: ReadonlyArray<{ readonly x: number; readonly y: number }> = [
  { x: NIGHTCLUB_RECT.x + 784, y: NIGHTCLUB_RECT.y + 322 },
  { x: NIGHTCLUB_RECT.x + 828, y: NIGHTCLUB_RECT.y + 322 },
  { x: NIGHTCLUB_RECT.x + 872, y: NIGHTCLUB_RECT.y + 322 },
];

/** DJ 台后方驻场高脚凳（朝南面向舞池） */
export const NIGHTCLUB_DJ_SEAT = {
  x: NIGHTCLUB_RECT.x + 480,
  y: NIGHTCLUB_RECT.y + 72,
} as const;

/* ------------------------------------------------------------------ *
 * 碰撞与坐标判定
 * ------------------------------------------------------------------ */

/** 夜店室内四面围墙 */
export const NIGHTCLUB_FENCE_SOLIDS: ReadonlyArray<SolidRect> = roomWallsClosed(NIGHTCLUB_RECT);

/** VIP 卡座北侧靠背窄条：只拦背面穿背入座，正面与座面畅通 */
export const NIGHTCLUB_SOFA_SOLIDS: ReadonlyArray<SolidRect> = NIGHTCLUB_VIP_SOFAS.map((sofa) => ({
  kind: 'prop' as const,
  x: sofa.x - 32,
  y: sofa.seatY - 22,
  w: 64,
  h: 8,
}));

/** 夜店室内碰撞汇总（舞池中央与南门入口通道全程零障碍） */
export const NIGHTCLUB_SOLIDS: ReadonlyArray<SolidRect> = [
  ...NIGHTCLUB_FENCE_SOLIDS,
  {
    kind: 'desk',
    x: NIGHTCLUB_DJ_BOOTH.x,
    y: NIGHTCLUB_DJ_BOOTH.y,
    w: NIGHTCLUB_DJ_BOOTH.w,
    h: NIGHTCLUB_DJ_BOOTH.h,
  },
  ...NIGHTCLUB_SPEAKERS.map((speaker) => ({
    kind: 'prop' as const,
    x: speaker.x,
    y: speaker.y,
    w: speaker.w,
    h: speaker.h,
  })),
  {
    kind: 'desk',
    x: NIGHTCLUB_BAR_COUNTER.x,
    y: NIGHTCLUB_BAR_COUNTER.y,
    w: NIGHTCLUB_BAR_COUNTER.w,
    h: NIGHTCLUB_BAR_COUNTER.h,
  },
  ...NIGHTCLUB_SOFA_SOLIDS,
];

/** 判断坐标是否处于夜店室内可走区 */
export function inNightclubInterior(x: number, y: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  return rectContains(NIGHTCLUB_RECT, x, y);
}

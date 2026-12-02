/**
 * 室内空间与建筑碰撞定义（企业大楼室内 / 电影院室内 / 监狱室内 + 主地图建筑占位）。
 *
 * 与 layout.ts 同一条纪律：坐标全部由 `INDOOR_SCENES` 与 `EXTERIOR_BUILDINGS` 派生，
 * 严禁 Math.random / Math.sin / Math.cos，零 Pixi/DOM/Node 依赖。
 */

import { DIRECTION, POSE, type Direction, type Pose } from '../constants';
import type { WorldRect } from './geometry';
import { EXTERIOR_BUILDING_LIST, EXTERIOR_BUILDINGS, INDOOR_SCENES } from './interiors';

export type SeatKind = 'chair' | 'toilet' | 'stool' | 'sofa' | 'couch' | 'cinema' | 'bench' | 'bed';

export const BENCH_SEAT_OFFSET = 12;

export interface SeatInstance {
  id: number;
  x: number;
  y: number;
  facing: Direction;
  kind: SeatKind;
  desk: number;
  variant?: number;
  group?: string;
}

export function seatPose(kind: SeatKind): Pose {
  return kind === 'bed' ? POSE.Lie : POSE.Sit;
}

export interface DeskInstance {
  x: number;
  y: number;
  facing: Direction;
}

const FACING_VECTOR: Record<Direction, { x: number; y: number }> = {
  [DIRECTION.Down]: { x: 0, y: 1 },
  [DIRECTION.Left]: { x: -1, y: 0 },
  [DIRECTION.Right]: { x: 1, y: 0 },
  [DIRECTION.Up]: { x: 0, y: -1 },
};

export interface Workstation {
  desk: DeskInstance;
  seat: Omit<SeatInstance, 'id' | 'desk' | 'kind'>;
}

export type PropKind =
  | 'lamp'
  | 'bench'
  | 'bin'
  | 'sign'
  | 'board'
  | 'sink'
  | 'vending'
  | 'bike'
  | 'table'
  | 'plant'
  | 'cooler'
  | 'coffee'
  | 'sideTable'
  | 'coffeeTable'
  | 'hedge'
  | 'ladder'
  | 'logo'
  | 'bulletin'
  | 'newsboard'
  | 'bamboo'
  | 'taihu'
  | 'jukebox'
  /** 广场今日画板：96×64 的画纸区由动态纹理覆盖，静态贴图只画木框与底座 */
  | 'paintboard'
  /** 广场牛马园留言建议板：软木告示面 + 彩色便签，静态贴图，不需要动态纹理 */
  | 'suggestionboard';

export interface PropInstance {
  kind: PropKind;
  x: number;
  y: number;
  variant?: number;
}

export type SolidKind = 'wall' | 'desk' | 'fixture' | 'prop';

export interface SolidRect extends WorldRect {
  kind: SolidKind;
}

export function isSelfSolidProp(kind: PropKind): boolean {
  return PROP_FOOTPRINT[kind] !== undefined;
}

export function propSolids(props: readonly PropInstance[]): SolidRect[] {
  const out: SolidRect[] = [];
  for (const prop of props) {
    const solid = propSolid(prop);
    if (solid) out.push(solid);
  }
  return out;
}

const PROP_FOOTPRINT: Partial<Record<PropKind, { w: number; h: number }>> = {
  vending: { w: 30, h: 16 },
  cooler: { w: 18, h: 14 },
  coffee: { w: 20, h: 14 },
  bench: { w: 40, h: 16 },
  table: { w: 38, h: 18 },
  coffeeTable: { w: 44, h: 12 },
  bike: { w: 38, h: 14 },
  bamboo: { w: 22, h: 10 },
  taihu: { w: 24, h: 14 },
};

export function propSolid(prop: PropInstance): SolidRect | undefined {
  const size = PROP_FOOTPRINT[prop.kind];
  if (!size) return undefined;
  return {
    kind: 'prop',
    x: prop.x - size.w / 2,
    y: prop.y - size.h,
    w: size.w,
    h: size.h,
  };
}

export interface DoorSpec {
  side: 'north' | 'south' | 'east' | 'west';
  from: number;
  to: number;
}

export type FloorKind = 'wood' | 'walnut' | 'tile' | 'cinema' | 'concrete';

export interface BuildingSpec {
  name: string;
  rect: WorldRect;
  floor: FloorKind;
}

/** 墙厚：碰撞与视觉共用，玩家半径 9 贴墙时不会穿过 10px 墙体 */
export const WALL_THICKNESS = 10;

/** 封闭房间四面外墙碰撞 */
export function roomWallsClosed(rect: WorldRect): SolidRect[] {
  const t = WALL_THICKNESS;
  const { x, y, w, h } = rect;
  return [
    { kind: 'wall', x, y, w, h: t },
    { kind: 'wall', x, y: y + h - t, w, h: t },
    { kind: 'wall', x, y, w: t, h },
    { kind: 'wall', x: x + w - t, y, w: t, h },
  ];
}

/* ------------------------------------------------------------------ *
 * 企业大楼（主地图建筑占位 + 室内三区：工作区 / 会议室 / 迎宾大厅）
 * ------------------------------------------------------------------ */

export const ROOM_W = 640;
export const ROOM_H = 440;
export const CORRIDOR_H = 160;

/** 主地图企业大楼建筑占位（供 `WORLD_LAYOUT.office`、种树留白与区界使用） */
export const CAMPUS_RECT: WorldRect = EXTERIOR_BUILDINGS.office.rect;

const OFFICE_INDOOR = INDOOR_SCENES.office.rect;
/** 北排西：开放工作区（8 工位双工位岛 + 茶水打印区） */
export const WORKROOM: WorldRect = { x: OFFICE_INDOOR.x, y: OFFICE_INDOOR.y, w: ROOM_W, h: ROOM_H };
/** 北排东：玻璃隔断会议室（会议桌 + 8 把椅子 + 投屏） */
export const MEETING_ROOM: WorldRect = {
  x: OFFICE_INDOOR.x + ROOM_W,
  y: OFFICE_INDOOR.y,
  w: OFFICE_INDOOR.w - ROOM_W,
  h: ROOM_H,
};
/** 南侧迎宾大厅：160px 宽敞大厅（西侧休息沙发 + 中央前台 + 出口门垫） */
export const COMPANY_CORRIDOR: WorldRect = {
  x: OFFICE_INDOOR.x,
  y: OFFICE_INDOOR.y + ROOM_H,
  w: OFFICE_INDOOR.w,
  h: CORRIDOR_H,
};

/** 老板室：大厅西端隔出来的独立办公室（314×160） */
export const BOSS_ROOM: WorldRect = {
  x: OFFICE_INDOOR.x,
  y: OFFICE_INDOOR.y + ROOM_H,
  w: 314,
  h: CORRIDOR_H,
};

/** 迎宾大厅前台接待台（位于南门中轴左侧、老板室东侧，不挡主通道直线动线；kind:'prop' 由渲染层画 2.5D 立式台面） */
export const OFFICE_RECEPTION: SolidRect = {
  kind: 'prop',
  x: COMPANY_CORRIDOR.x + 360,
  y: COMPANY_CORRIDOR.y + 40,
  w: 120,
  h: 22,
};

/** 工作区西南茶水吧台（微波炉、水槽与饮水冲泡台，北侧配独立茶歇圆桌与圆凳） */
export const OFFICE_PANTRY_BAR: SolidRect = {
  kind: 'prop',
  x: WORKROOM.x + 36,
  y: WORKROOM.y + 410,
  w: 148,
  h: 22,
};

/** 工作区西南茶歇圆桌（两侧配可坐圆凳，面向茶桌对坐小憩） */
export const OFFICE_TEA_TABLE: SolidRect = {
  kind: 'prop',
  x: WORKROOM.x + 90,
  y: WORKROOM.y + 340,
  w: 40,
  h: 24,
};

/** 迎宾大厅双人沙发靠背窄碰撞条（防止从靠背正后方穿模） */
export const OFFICE_LOUNGE_BACK_SOLID: SolidRect = {
  kind: 'prop',
  x: COMPANY_CORRIDOR.x + COMPANY_CORRIDOR.w - 294,
  y: COMPANY_CORRIDOR.y + 30,
  w: 118,
  h: 8,
};

/** 企业大楼室内新增细节锚点（渲染层与本地交互共用） */
export const OFFICE_DECOR_ANCHORS = {
  clockInLeft: { x: COMPANY_CORRIDOR.x + 498, y: COMPANY_CORRIDOR.y + 66 },
  clockInRight: { x: COMPANY_CORRIDOR.x + 622, y: COMPANY_CORRIDOR.y + 66 },
  serverRack: { x: WORKROOM.x + 598, y: WORKROOM.y + 44 },
  archiveCabinet: { x: WORKROOM.x + 46, y: WORKROOM.y + 44 },
  trophyCabinet: { x: COMPANY_CORRIDOR.x + 920, y: COMPANY_CORRIDOR.y + 36 },
  podium: { x: MEETING_ROOM.x + 392, y: MEETING_ROOM.y + 82 },
} as const;

/* ------------------------------------------------------------------ *
 * 电影院（室内放映厅 + 售票爆米花大堂）
 * ------------------------------------------------------------------ */

const CINEMA_INDOOR = INDOOR_SCENES.cinema.rect;
/** 放映厅主厅：北墙巨幕 + 居中 7 连座 × 3 排共 21 座观影椅 */
export const HOME_THEATER: WorldRect = {
  x: CINEMA_INDOOR.x,
  y: CINEMA_INDOOR.y,
  w: CINEMA_INDOOR.w,
  h: 380,
};

/** 电影院室外门前铺装（主地图上） */
export const HOME_THEATER_DOOR_PAVING: WorldRect = {
  x: EXTERIOR_BUILDINGS.cinema.doorTrigger.x - 16,
  y: EXTERIOR_BUILDINGS.cinema.rect.y + EXTERIOR_BUILDINGS.cinema.rect.h,
  w: 96,
  h: 48,
};

/** 北墙巨幕：300×64 居中 */
export const THEATER_SCREEN = {
  x: HOME_THEATER.x + (HOME_THEATER.w - 300) / 2,
  y: HOME_THEATER.y + 12,
  w: 300,
  h: 64,
} as const;

export const THEATER_SPEAKERS: ReadonlyArray<{ x: number; y: number }> = [
  { x: HOME_THEATER.x + 28, y: HOME_THEATER.y + 56 },
  { x: HOME_THEATER.x + HOME_THEATER.w - 28, y: HOME_THEATER.y + 56 },
  { x: HOME_THEATER.x + 28, y: HOME_THEATER.y + 290 },
  { x: HOME_THEATER.x + HOME_THEATER.w - 28, y: HOME_THEATER.y + 290 },
];

/** 居中 7 连座黄金观影位：每排一条连续座位带，两侧各留一条宽走道 */
const THEATER_SEAT_XS = [
  HOME_THEATER.x + 328,
  HOME_THEATER.x + 372,
  HOME_THEATER.x + 416,
  HOME_THEATER.x + 460,
  HOME_THEATER.x + 504,
  HOME_THEATER.x + 548,
  HOME_THEATER.x + 592,
] as const;
const THEATER_ROW_YS = [
  HOME_THEATER.y + 144,
  HOME_THEATER.y + 212,
  HOME_THEATER.y + 280,
] as const;

export const THEATER_SEATS: Array<Omit<SeatInstance, 'id' | 'desk'>> = THEATER_ROW_YS.flatMap((y) =>
  THEATER_SEAT_XS.map((x) => ({ x, y, facing: DIRECTION.Up, kind: 'cinema' as const })),
);

/** 电影院大堂西侧票房售票台 */
export const CINEMA_BOX_OFFICE: SolidRect = {
  kind: 'prop',
  x: CINEMA_INDOOR.x + 56,
  y: CINEMA_INDOOR.y + 398,
  w: 132,
  h: 24,
};

/** 电影院大堂东侧爆米花与可乐小食吧台 */
export const CINEMA_CONCESSION: SolidRect = {
  kind: 'prop',
  x: CINEMA_INDOOR.x + 652,
  y: CINEMA_INDOOR.y + 398,
  w: 144,
  h: 24,
};

/** 电影院大堂等候双人沙发靠背窄碰撞条 */
export const CINEMA_LOBBY_BACK_SOLID: SolidRect = {
  kind: 'prop',
  x: CINEMA_INDOOR.x + 220,
  y: CINEMA_INDOOR.y + 394,
  w: 118,
  h: 8,
};

/** 电影院大堂新增等候双人沙发 */
export const CINEMA_LOBBY_SEATS: Array<Omit<SeatInstance, 'id' | 'desk'>> = [
  { x: CINEMA_INDOOR.x + 248, y: CINEMA_INDOOR.y + 418, facing: DIRECTION.Down, kind: 'couch', variant: 0 },
  { x: CINEMA_INDOOR.x + 310, y: CINEMA_INDOOR.y + 418, facing: DIRECTION.Down, kind: 'couch', variant: 1 },
];

/** 电影院大堂与放映厅新增细节锚点（渲染层与本地交互共用） */
export const CINEMA_DECOR_ANCHORS = {
  ticketGate: { x: CINEMA_INDOOR.x + 460, y: CINEMA_INDOOR.y + 388 },
  standee: { x: CINEMA_INDOOR.x + 48, y: CINEMA_INDOOR.y + 468 },
  selfKiosk: { x: CINEMA_INDOOR.x + CINEMA_INDOOR.w - 38, y: CINEMA_INDOOR.y + 452 },
  aisleLeftX: HOME_THEATER.x + 275,
  aisleRightX: HOME_THEATER.x + 641,
} as const;

/* ------------------------------------------------------------------ *
 * 监狱（室内三牢房 + 狱警登记台 + 放风走廊）
 * ------------------------------------------------------------------ */

export const JAIL: WorldRect = INDOOR_SCENES.prison.rect;
/** 监狱南侧门洞（语义坐标，供布局与文档参照） */
export const JAIL_DOOR: DoorSpec = {
  side: 'south',
  from: INDOOR_SCENES.prison.exitMat.x,
  to: INDOOR_SCENES.prison.exitMat.x + INDOOR_SCENES.prison.exitMat.w,
};
/** 监狱室外门前铺装（主地图上） */
export const JAIL_DOOR_PAVING: WorldRect = {
  x: EXTERIOR_BUILDINGS.prison.doorTrigger.x - 16,
  y: EXTERIOR_BUILDINGS.prison.rect.y + EXTERIOR_BUILDINGS.prison.rect.h,
  w: 96,
  h: 48,
};

/**
 * 监狱门外保安值守岗位：贴着门前铺装左右分列，不挡正门进出动线。
 *
 * 2 个点与 `GUARD_COUNT` 一一对应，出生即站岗；左右分列并全部朝向园区（南），
 * 让玩家从广场方向过来时能直接看到警服与警灯。
 */
export const JAIL_GUARD_POSTS: ReadonlyArray<{ x: number; y: number; direction: Direction }> = [
  { x: JAIL_DOOR_PAVING.x + 8, y: JAIL_DOOR_PAVING.y + 10, direction: DIRECTION.Down },
  { x: JAIL_DOOR_PAVING.x + 88, y: JAIL_DOOR_PAVING.y + 10, direction: DIRECTION.Down },
];

/** 监狱中央牢房反省点与左右两间牢房锚点（对齐三间牢房 64px 入口中线） */
export const JAIL_ANCHOR = { x: JAIL.x + 260, y: JAIL.y + 130 } as const;
export const JAIL_ANCHORS: ReadonlyArray<{ x: number; y: number }> = [
  { x: JAIL.x + 91, y: JAIL.y + 130 },
  JAIL_ANCHOR,
  { x: JAIL.x + 429, y: JAIL.y + 130 },
];

/** 监狱西南角狱警值班登记台底座（`kind: 'prop'` 跳过白墙绘制，由 interior-art 绘制精细木铁台面） */
export const JAIL_WARDEN_DESK: SolidRect = {
  kind: 'prop',
  x: JAIL.x + 28,
  y: JAIL.y + 262,
  w: 104,
  h: 26,
};

/** 监狱三间监室内的可坐反省木凳（每间 1 把，面朝南侧铁栏） */
export const JAIL_SEATS: Array<Omit<SeatInstance, 'id' | 'desk'>> = [
  { x: JAIL.x + 48, y: JAIL.y + 82, facing: DIRECTION.Down, kind: 'stool' },
  { x: JAIL.x + 218, y: JAIL.y + 82, facing: DIRECTION.Down, kind: 'stool' },
  { x: JAIL.x + 388, y: JAIL.y + 82, facing: DIRECTION.Down, kind: 'stool' },
];

export const DESK_W = 88;
export const DESK_H = 40;
export const CHAIR_GAP = 20;

export function deskFootprint(facing: Direction): { w: number; h: number } {
  const horizontal = facing === DIRECTION.Left || facing === DIRECTION.Right;
  return horizontal ? { w: DESK_H, h: DESK_W } : { w: DESK_W, h: DESK_H };
}

export function chairOffset(facing: Direction): number {
  const { w, h } = deskFootprint(facing);
  // 朝北坐（人坐在桌子南侧、背对镜头）时多让 12px：
  // 角色是一张 59px 高的 sprite，椅子贴太近，后脑勺会把显示器整块盖住。
  const faceUpBonus = facing === DIRECTION.Up ? 12 : 0;
  return Math.min(w, h) / 2 + CHAIR_GAP + faceUpBonus;
}

export function deskDepthOffset(facing: Direction): number {
  const horizontal = facing === DIRECTION.Left || facing === DIRECTION.Right;
  return horizontal ? -2 : DESK_H / 2;
}

export function workstation(x: number, y: number, facing: Direction): Workstation {
  const dir = FACING_VECTOR[facing];
  const gap = chairOffset(facing);
  return {
    desk: { x, y, facing },
    seat: { x: x - dir.x * gap, y: y - dir.y * gap, facing },
  };
}

/** 企业大楼室内外墙与隔断 */
const officeSolids: SolidRect[] = [
  ...roomWallsClosed(OFFICE_INDOOR),
  // 工作区与会议室隔墙（中间留 110px 通道对齐工位区南侧横廊）
  { kind: 'wall', x: WORKROOM.x + WORKROOM.w - 5, y: WORKROOM.y + 10, w: WALL_THICKNESS, h: 200 },
  { kind: 'wall', x: WORKROOM.x + WORKROOM.w - 5, y: WORKROOM.y + 320, w: WALL_THICKNESS, h: 120 },
  // 工作区南隔断（留 160px 敞口连向迎宾大厅）
  { kind: 'wall', x: WORKROOM.x + 10, y: WORKROOM.y + ROOM_H - 5, w: 230, h: WALL_THICKNESS },
  { kind: 'wall', x: WORKROOM.x + 400, y: WORKROOM.y + ROOM_H - 5, w: 235, h: WALL_THICKNESS },
  // 会议室南隔断（留 140px 敞口连向迎宾大厅）
  { kind: 'wall', x: MEETING_ROOM.x + 5, y: MEETING_ROOM.y + ROOM_H - 5, w: 165, h: WALL_THICKNESS },
  { kind: 'wall', x: MEETING_ROOM.x + 310, y: MEETING_ROOM.y + ROOM_H - 5, w: 160, h: WALL_THICKNESS },
  OFFICE_RECEPTION,
  OFFICE_PANTRY_BAR,
  OFFICE_TEA_TABLE,
  OFFICE_LOUNGE_BACK_SOLID,
];

/** 电影院室内外墙 + 厅堂隔墙 + 大堂售票/小食吧台 */
const cinemaSolids: SolidRect[] = [
  ...roomWallsClosed(CINEMA_INDOOR),
  // 放映厅与大堂之间的声学隔墙（中央留 180px 宽红毯入口）
  { kind: 'wall', x: CINEMA_INDOOR.x + 10, y: CINEMA_INDOOR.y + 375, w: 360, h: WALL_THICKNESS },
  { kind: 'wall', x: CINEMA_INDOOR.x + 550, y: CINEMA_INDOOR.y + 375, w: 360, h: WALL_THICKNESS },
  CINEMA_BOX_OFFICE,
  CINEMA_CONCESSION,
  CINEMA_LOBBY_BACK_SOLID,
];

/** 三间牢房南侧铁栅栏底座（对齐 interior-art 前景铁栏精灵脚底 y+190） */
export const JAIL_CELL_BAR_SOLIDS: ReadonlyArray<SolidRect> = [
  { kind: 'prop', x: JAIL.x + 10, y: JAIL.y + 182, w: 49, h: 8 },
  { kind: 'prop', x: JAIL.x + 123, y: JAIL.y + 182, w: 49, h: 8 },
  { kind: 'prop', x: JAIL.x + 182, y: JAIL.y + 182, w: 46, h: 8 },
  { kind: 'prop', x: JAIL.x + 292, y: JAIL.y + 182, w: 46, h: 8 },
  { kind: 'prop', x: JAIL.x + 348, y: JAIL.y + 182, w: 49, h: 8 },
  { kind: 'prop', x: JAIL.x + 461, y: JAIL.y + 182, w: 49, h: 8 },
];

/** 监狱室内外墙 + 三间牢房隔墙 + 南侧铁栅栏底座（每间正中留 64px 敞开滑门） + 值班台 */
const jailSolids: SolidRect[] = [
  ...roomWallsClosed(JAIL),
  // 牢房纵隔墙（分成 3 间独立监室）
  { kind: 'wall', x: JAIL.x + 172, y: JAIL.y + 10, w: WALL_THICKNESS, h: 180 },
  { kind: 'wall', x: JAIL.x + 338, y: JAIL.y + 10, w: WALL_THICKNESS, h: 180 },
  ...JAIL_CELL_BAR_SOLIDS,
  // 西南值班狱警登记台底座
  JAIL_WARDEN_DESK,
];

/** 主地图无多边形轮廓的建筑实心占地碰撞（带 collisionPolygon 的建筑由 collision.ts 注册多边形） */
const exteriorSolids: SolidRect[] = EXTERIOR_BUILDING_LIST.filter((b) => !b.collisionPolygon).map((b) => ({
  kind: 'wall' as const,
  x: b.rect.x,
  y: b.rect.y,
  w: b.rect.w,
  h: b.rect.h,
}));

export const MEETING_TABLE: SolidRect = {
  kind: 'fixture',
  x: MEETING_ROOM.x + 130,
  y: MEETING_ROOM.y + 168,
  w: 220,
  h: 100,
};

const MEETING_SEATS: Array<{ x: number; y: number; facing: Direction }> = [
  { x: MEETING_ROOM.x + 176, y: MEETING_ROOM.y + 138, facing: DIRECTION.Down },
  { x: MEETING_ROOM.x + 240, y: MEETING_ROOM.y + 138, facing: DIRECTION.Down },
  { x: MEETING_ROOM.x + 304, y: MEETING_ROOM.y + 138, facing: DIRECTION.Down },
  { x: MEETING_ROOM.x + 176, y: MEETING_ROOM.y + 298, facing: DIRECTION.Up },
  { x: MEETING_ROOM.x + 240, y: MEETING_ROOM.y + 298, facing: DIRECTION.Up },
  { x: MEETING_ROOM.x + 304, y: MEETING_ROOM.y + 298, facing: DIRECTION.Up },
];

const MEETING_END_SEATS: Array<{ x: number; y: number; facing: Direction }> = [
  { x: MEETING_ROOM.x + 102, y: MEETING_ROOM.y + 218, facing: DIRECTION.Right },
  { x: MEETING_ROOM.x + 378, y: MEETING_ROOM.y + 218, facing: DIRECTION.Left },
];

const WORK_DESK_XS = [
  WORKROOM.x + 110,
  WORKROOM.x + 214,
  WORKROOM.x + 426,
  WORKROOM.x + 530,
] as const;
const WORK_DESK_NORTH_Y = WORKROOM.y + 136;
const WORK_DESK_SOUTH_Y = WORKROOM.y + 180;

/** 老板工位：老板室里的独立大桌，坐北朝南，南侧留出对向来访位空间 */
export const BOSS_STATION: Workstation = workstation(BOSS_ROOM.x + 172, BOSS_ROOM.y + 76, DIRECTION.Down);

export const WORKSTATIONS: ReadonlyArray<Workstation> = [
  BOSS_STATION,
  // 背靠背对坐双工位岛：北排坐桌北朝南、南排坐桌南朝北，显示器贴合中央磨砂屏风
  ...WORK_DESK_XS.map((x) => workstation(x, WORK_DESK_NORTH_Y, DIRECTION.Down)),
  ...WORK_DESK_XS.map((x) => workstation(x, WORK_DESK_SOUTH_Y, DIRECTION.Up)),
];

export const OFFICE_LOUNGE_SEATS: Array<Omit<SeatInstance, 'id' | 'desk'>> = [
  { x: COMPANY_CORRIDOR.x + COMPANY_CORRIDOR.w - 266, y: COMPANY_CORRIDOR.y + 54, facing: DIRECTION.Down, kind: 'couch', variant: 0 },
  { x: COMPANY_CORRIDOR.x + COMPANY_CORRIDOR.w - 204, y: COMPANY_CORRIDOR.y + 54, facing: DIRECTION.Down, kind: 'couch', variant: 1 },
];

/** 企业大楼新增可坐位：工作区茶歇圆桌对坐圆凳 + 迎宾大厅前台值班椅 */
export const OFFICE_EXTRA_SEATS: Array<Omit<SeatInstance, 'id' | 'desk'>> = [
  { x: WORKROOM.x + 68, y: WORKROOM.y + 352, facing: DIRECTION.Right, kind: 'stool' },
  { x: WORKROOM.x + 152, y: WORKROOM.y + 352, facing: DIRECTION.Left, kind: 'stool' },
  { x: COMPANY_CORRIDOR.x + 420, y: COMPANY_CORRIDOR.y + 22, facing: DIRECTION.Down, kind: 'chair' },
];

export const AREA_LOGOS: PropInstance[] = [
  { kind: 'logo', variant: 0, x: WORKROOM.x + 608, y: WORKROOM.y + 412 },
  { kind: 'logo', variant: 1, x: MEETING_ROOM.x + 128, y: MEETING_ROOM.y + 412 },
];

export const MEETING_PROPS: PropInstance[] = [
  { kind: 'plant', x: MEETING_ROOM.x + 440, y: MEETING_ROOM.y + 48 },
  { kind: 'bin', x: MEETING_ROOM.x + 444, y: MEETING_ROOM.y + 116 },
];

export const WORK_PROPS: PropInstance[] = [
  { kind: 'coffee', x: WORKROOM.x + 204, y: WORKROOM.y + 422 },
  { kind: 'cooler', x: WORKROOM.x + 420, y: WORKROOM.y + 422 },
  { kind: 'plant', x: WORKROOM.x + 32, y: WORKROOM.y + 34 },
  { kind: 'bin', x: WORKROOM.x + 24, y: WORKROOM.y + 426 },
];

/** 室内大厅与公共区陈设（电影院大堂、企业迎宾厅、监狱走廊） */
export const INDOOR_EXTRA_PROPS: PropInstance[] = [
  // 企业大楼迎宾大厅（东侧休息区茶几 + 绿植 + 东侧售货机，避开西端老板室）
  { kind: 'coffeeTable', x: COMPANY_CORRIDOR.x + COMPANY_CORRIDOR.w - 235, y: COMPANY_CORRIDOR.y + 114 },
  { kind: 'plant', x: COMPANY_CORRIDOR.x + COMPANY_CORRIDOR.w - 34, y: COMPANY_CORRIDOR.y + 132 },
  { kind: 'plant', x: COMPANY_CORRIDOR.x + 338, y: COMPANY_CORRIDOR.y + 34 },
  { kind: 'plant', x: COMPANY_CORRIDOR.x + 658, y: COMPANY_CORRIDOR.y + 34 },
  { kind: 'vending', x: COMPANY_CORRIDOR.x + COMPANY_CORRIDOR.w - 66, y: COMPANY_CORRIDOR.y + 66 },
  // 电影院大堂（售货机让至东墙南角，腾出吧台与等候区）
  { kind: 'vending', x: CINEMA_INDOOR.x + CINEMA_INDOOR.w - 72, y: CINEMA_INDOOR.y + 492 },
  { kind: 'plant', x: CINEMA_INDOOR.x + 28, y: CINEMA_INDOOR.y + 494 },
  { kind: 'plant', x: CINEMA_INDOOR.x + CINEMA_INDOOR.w - 28, y: CINEMA_INDOOR.y + 494 },
  // 监狱走廊（值班台旁饮水机 + 东南角垃圾桶，留出东侧身高拍照区）
  { kind: 'cooler', x: JAIL.x + 156, y: JAIL.y + 286 },
  { kind: 'bin', x: JAIL.x + JAIL.w - 32, y: JAIL.y + 368 },
];

/** 主地图各建筑门前铺装 */
export const DOOR_PAVING: WorldRect[] = [
  {
    x: EXTERIOR_BUILDINGS.office.doorTrigger.x - 16,
    y: EXTERIOR_BUILDINGS.office.rect.y + EXTERIOR_BUILDINGS.office.rect.h,
    w: 96,
    h: 48,
  },
  HOME_THEATER_DOOR_PAVING,
  JAIL_DOOR_PAVING,
];

export const CAMPUS_BUILDINGS: BuildingSpec[] = [
  { name: '工作区', rect: WORKROOM, floor: 'wood' },
  { name: '会议室', rect: MEETING_ROOM, floor: 'walnut' },
  { name: '企业大楼大厅', rect: COMPANY_CORRIDOR, floor: 'tile' },
  { name: '电影院', rect: CINEMA_INDOOR, floor: 'cinema' },
  { name: '监狱', rect: JAIL, floor: 'concrete' },
];

export const CAMPUS_SOLIDS: SolidRect[] = [
  ...exteriorSolids,
  ...officeSolids,
  ...cinemaSolids,
  ...jailSolids,
  MEETING_TABLE,
];

export const CAMPUS_SEATS: Array<Omit<SeatInstance, 'id' | 'desk'>> = [
  ...MEETING_SEATS.map((seat) => ({ ...seat, kind: 'chair' as const })),
  ...MEETING_END_SEATS.map((seat) => ({ ...seat, kind: 'chair' as const })),
];

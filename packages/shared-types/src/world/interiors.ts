/**
 * 独立室内场景与主地图建筑入口注册表（Coordinate-Pocket 架构）。
 *
 * 设计原理（高性能 + 零协议膨胀）：
 * 1) 4 个室内场景放置在 `8192×8192` 世界空间中彼此及主岛间距 ≥ 1,600px（> `VIEW_RADIUS = 1000`）
 *    的独立坐标口袋内，服务端现有 AOI 空间网格天然实现室内外玩家零串流隔离；
 * 2) 客户端根据 `sceneIdAt(x, y)` 一次切换容器显隐，进入室内时主岛整棵渲染树休眠（0 Draw Call）；
 * 3) 纯数据 + 纯函数，严禁引入 Pixi、React、DOM 或 Node API。
 */

import { DIRECTION, type Direction } from '../constants';
import { rectContains, type Point, type WorldRect } from './geometry';

export type IndoorSceneId = 'office' | 'cinema' | 'hospital' | 'prison' | 'church' | 'nightclub';
export type SceneId = 'overworld' | IndoorSceneId;

export interface IndoorSceneSpec {
  readonly id: IndoorSceneId;
  readonly name: string;
  /** 室内房间可走区域矩形（含四面 10px 墙体） */
  readonly rect: WorldRect;
  /** 相机夹紧包围盒（四周留白，用于展示深靛室内背景框） */
  readonly bounds: WorldRect;
  /** 南侧出口传送门垫（踩上返回主地图） */
  readonly exitMat: WorldRect;
  /** 从主地图进门后的室内落点 */
  readonly entryPoint: { readonly x: number; readonly y: number; readonly direction: Direction };
}

export interface ExteriorBuildingSpec {
  readonly id: IndoorSceneId;
  readonly name: string;
  readonly district: 'corporate' | 'service';
  /** 主地图建筑实心占地（不可穿透，用作外包盒与 AI 贴图基准） */
  readonly rect: WorldRect;
  /** 可选多边形碰撞轮廓（八边形/切角建筑贴合实际可见外轮廓） */
  readonly collisionPolygon?: ReadonlyArray<Point>;
  /** 门前传送门感应区（踩上进入对应室内场景） */
  readonly doorTrigger: WorldRect;
  /** 从室内出门后的主地图落点（位于门外安全空地，不重触发进门） */
  readonly exitPoint: { readonly x: number; readonly y: number; readonly direction: Direction };
}

export interface PortalSpec {
  readonly id: string;
  readonly sourceScene: SceneId;
  readonly targetScene: SceneId;
  readonly fromRect: WorldRect;
  readonly toX: number;
  readonly toY: number;
  readonly toDir: Direction;
}

/** 4 个独立室内场景口袋（任意两场景及主岛之间距离 > 1,600px） */
export const INDOOR_SCENES: Readonly<Record<IndoorSceneId, IndoorSceneSpec>> = {
  office: {
    id: 'office',
    name: '企业大楼',
    rect: { x: 500, y: 500, w: 1120, h: 600 },
    bounds: { x: 420, y: 420, w: 1280, h: 760 },
    exitMat: { x: 1028, y: 1060, w: 64, h: 40 },
    entryPoint: { x: 1060, y: 1028, direction: DIRECTION.Up },
  },
  cinema: {
    id: 'cinema',
    name: '电影院',
    rect: { x: 3200, y: 500, w: 920, h: 520 },
    bounds: { x: 3120, y: 420, w: 1080, h: 680 },
    exitMat: { x: 3628, y: 980, w: 64, h: 40 },
    entryPoint: { x: 3660, y: 936, direction: DIRECTION.Up },
  },
  hospital: {
    id: 'hospital',
    name: '医院',
    rect: { x: 5800, y: 500, w: 560, h: 440 },
    bounds: { x: 5720, y: 420, w: 720, h: 600 },
    exitMat: { x: 6048, y: 900, w: 64, h: 40 },
    entryPoint: { x: 6080, y: 856, direction: DIRECTION.Up },
  },
  prison: {
    id: 'prison',
    name: '监狱',
    rect: { x: 3200, y: 6400, w: 520, h: 400 },
    bounds: { x: 3120, y: 6320, w: 680, h: 560 },
    exitMat: { x: 3428, y: 6760, w: 64, h: 40 },
    entryPoint: { x: 3460, y: 6716, direction: DIRECTION.Up },
  },
  // 教堂中殿：960×620 的纵深大厅，与其它口袋及主岛间距 > 2400px。
  church: {
    id: 'church',
    name: '教堂',
    rect: { x: 6300, y: 7100, w: 960, h: 620 },
    bounds: { x: 6220, y: 7020, w: 1120, h: 780 },
    exitMat: { x: 6748, y: 7680, w: 64, h: 40 },
    entryPoint: { x: 6780, y: 7648, direction: DIRECTION.Up },
  },
  // 夜店舞厅：960×620 的赛博霓虹大厅，与主岛及全部其它口袋间距 > 1580px。
  nightclub: {
    id: 'nightclub',
    name: '夜店',
    rect: { x: 500, y: 7000, w: 960, h: 620 },
    bounds: { x: 420, y: 6920, w: 1120, h: 780 },
    exitMat: { x: 948, y: 7580, w: 64, h: 40 },
    entryPoint: { x: 980, y: 7536, direction: DIRECTION.Up },
  },
} as const;

export const INDOOR_SCENE_LIST: ReadonlyArray<IndoorSceneSpec> = [
  INDOOR_SCENES.office,
  INDOOR_SCENES.cinema,
  INDOOR_SCENES.hospital,
  INDOOR_SCENES.prison,
  INDOOR_SCENES.church,
  INDOOR_SCENES.nightclub,
];

/** 主地图上的 4 栋独立像素房子（统一南向正门，便于展示立体立面与门廊） */
export const EXTERIOR_BUILDINGS: Readonly<Record<IndoorSceneId, ExteriorBuildingSpec>> = {
  // 2026-11 等比缩小到 0.8：原来 420×240 的楼和 64px 高的角色放一起像仓库。
  // 缩放围绕楼心、门洞保持在正中，所以 doorTrigger.x 不用改，只有楼底与出门点下移。
  office: {
    id: 'office',
    name: '企业大楼',
    district: 'corporate',
    // 外包盒（供贴图缩放与门前铺装派生）
    rect: { x: 2996, y: 3304, w: 268, h: 192 },
    // 2.5D 落地脚印：贴合玻璃/石材墙体左右缘（2998..3262）与底边（3493），让出北侧屋顶透视遮挡区
    collisionPolygon: [
      [3000, 3338],
      [3260, 3338],
      [3260, 3493],
      [3000, 3493],
    ],
    doorTrigger: { x: 3098, y: 3496, w: 64, h: 28 },
    exitPoint: { x: 3130, y: 3542, direction: DIRECTION.Down },
  },
  cinema: {
    id: 'cinema',
    name: '电影院',
    district: 'corporate',
    // 独立西侧星光广场终点，彻底与企业大楼前庭解耦错落
    rect: { x: 2671, y: 3823, w: 338, h: 184 },
    // 2.5D 落地脚印：贴合砖墙左右缘与底边，让出北侧斜坡屋顶遮挡区
    collisionPolygon: [
      [2675, 3856],
      [3005, 3856],
      [3005, 4004],
      [2675, 4004],
    ],
    doorTrigger: { x: 2808, y: 4007, w: 64, h: 28 },
    exitPoint: { x: 2840, y: 4053, direction: DIRECTION.Down },
  },
  hospital: {
    id: 'hospital',
    name: '医院',
    district: 'service',
    rect: { x: 5100, y: 3602, w: 260, h: 176 },
    // 2.5D 等轴八角外观：让出北侧高屋顶与南侧斜角外侧露出的草地，贴合可见石砌墙基与门前台阶
    collisionPolygon: [
      [5170, 3640],
      [5290, 3640],
      [5352, 3672],
      [5352, 3729],
      [5290, 3760],
      [5278, 3775],
      [5182, 3775],
      [5170, 3760],
      [5108, 3729],
      [5108, 3672],
    ],
    doorTrigger: { x: 5198, y: 3778, w: 64, h: 28 },
    exitPoint: { x: 5230, y: 3824, direction: DIRECTION.Down },
  },
  prison: {
    id: 'prison',
    name: '监狱',
    district: 'service',
    // 外包盒（供贴图缩放与门前铺装派生）
    rect: { x: 4824, y: 4240, w: 192, h: 160 },
    // 2.5D 堡垒落地轮廓：消除北侧陡坡屋顶与屋坡两侧留白的空气墙，贴合石墙基底与正门门框柱脚
    collisionPolygon: [
      [4832, 4292],
      [5008, 4292],
      [5015, 4326],
      [5015, 4396],
      [4944, 4396],
      [4944, 4399],
      [4896, 4399],
      [4896, 4396],
      [4825, 4396],
      [4825, 4326],
    ],
    doorTrigger: { x: 4888, y: 4400, w: 64, h: 28 },
    exitPoint: { x: 4920, y: 4446, direction: DIRECTION.Down },
  },
  // 教堂：北岬高地花园，300×252 的三尖塔立面与企业大楼、中央广场呈品字形错落
  church: {
    id: 'church',
    name: '教堂',
    district: 'corporate',
    rect: { x: 3530, y: 3098, w: 300, h: 252 },
    // 2.5D 落地脚印：左右各内缩 4px 贴合石墙，让出北侧尖顶与飞扶壁的屋顶透视遮挡区
    collisionPolygon: [
      [3534, 3132],
      [3826, 3132],
      [3826, 3347],
      [3534, 3347],
    ],
    doorTrigger: { x: 3648, y: 3350, w: 64, h: 28 },
    exitPoint: { x: 3680, y: 3396, direction: DIRECTION.Down },
  },
  // 夜店：服务区北翼霓虹街区，296×188 的赛博夜总会，南门接东主干道北延支路
  nightclub: {
    id: 'nightclub',
    name: '夜店',
    district: 'service',
    rect: { x: 4540, y: 3260, w: 296, h: 188 },
    collisionPolygon: [
      [4544, 3294],
      [4832, 3294],
      [4832, 3445],
      [4544, 3445],
    ],
    doorTrigger: { x: 4656, y: 3448, w: 64, h: 28 },
    exitPoint: { x: 4688, y: 3494, direction: DIRECTION.Down },
  },
} as const;

export const EXTERIOR_BUILDING_LIST: ReadonlyArray<ExteriorBuildingSpec> = [
  EXTERIOR_BUILDINGS.office,
  EXTERIOR_BUILDINGS.cinema,
  EXTERIOR_BUILDINGS.hospital,
  EXTERIOR_BUILDINGS.prison,
  EXTERIOR_BUILDINGS.church,
  EXTERIOR_BUILDINGS.nightclub,
];

/** 8 个双向传送门（4 个室外进门 + 4 个室内出门） */
export const PORTALS: ReadonlyArray<PortalSpec> = INDOOR_SCENE_LIST.flatMap((indoor) => {
  const ext = EXTERIOR_BUILDINGS[indoor.id];
  return [
    {
      id: `enter:${indoor.id}`,
      sourceScene: 'overworld' as const,
      targetScene: indoor.id,
      fromRect: ext.doorTrigger,
      toX: indoor.entryPoint.x,
      toY: indoor.entryPoint.y,
      toDir: indoor.entryPoint.direction,
    },
    {
      id: `exit:${indoor.id}`,
      sourceScene: indoor.id,
      targetScene: 'overworld' as const,
      fromRect: indoor.exitMat,
      toX: ext.exitPoint.x,
      toY: ext.exitPoint.y,
      toDir: ext.exitPoint.direction,
    },
  ];
});

export function indoorSceneById(id: IndoorSceneId): IndoorSceneSpec {
  return INDOOR_SCENES[id];
}

/** 判定坐标所属场景；不在任何室内口袋则返回 `'overworld'` */
export function sceneIdAt(x: number, y: number): SceneId {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return 'overworld';
  for (let i = 0; i < INDOOR_SCENE_LIST.length; i += 1) {
    const scene = INDOOR_SCENE_LIST[i]!;
    if (rectContains(scene.bounds, x, y)) return scene.id;
  }
  return 'overworld';
}

/** 点（及可选半径）是否落在任意室内口袋的可走区域内 */
export function isInAnyInterior(x: number, y: number, radius = 0): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(radius)) return false;
  const inset = radius > 0 ? radius : 0;
  for (let i = 0; i < INDOOR_SCENE_LIST.length; i += 1) {
    const { x: rx, y: ry, w, h } = INDOOR_SCENE_LIST[i]!.rect;
    if (x >= rx + inset && x <= rx + w - inset && y >= ry + inset && y <= ry + h - inset) {
      return true;
    }
  }
  return false;
}

/** 查询当前脚下是否踩中传送门；未踩中返回 undefined */
export function portalAt(x: number, y: number): PortalSpec | undefined {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
  for (let i = 0; i < PORTALS.length; i += 1) {
    const portal = PORTALS[i]!;
    if (rectContains(portal.fromRect, x, y)) return portal;
  }
  return undefined;
}

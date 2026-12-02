/**
 * 有机岛屿边界与陆地判定：服务端碰撞、客户端岸线纹理、林缘封边与小地图共用唯一真相。
 *
 * 舒展后的园区轮廓（27 顶点顺时针多边形，包围盒 x: 2380..5760 (w=3380), y: 2860..5120 (h=2260)）：
 * 完整容纳「中央迎宾广场 + 企业文化北西翼 + 服务东翼 + 南迎宾荷花湖畔公园」，
 * 且南北与四座独立室内口袋保持 >= 1,200px (> VIEW_RADIUS=1000) 的隔离距。
 *
 * 两条纪律不变：
 * - 相邻转角保持钝角过渡，确保海岸沙滩向内等距收缩 `ISLAND_SAND = 26` 时不产生折角自交；
 * - 零 Math.random / Math.sin / Math.cos，保证双端位一致。
 */

import { distanceSqToPolygon, pointInPolygon, polygonBounds, type Point, type WorldRect } from './geometry';

/** 海岸沙滩装饰带宽：从多边形海岸向内铺一条，玩家碰撞内缘正好贴在沙滩线内侧 */
export const ISLAND_SAND = 26;

/**
 * 27 顶点顺时针轮廓：包住教堂北岬、企业区、星光影院西岬、中央迎宾广场、
 * 服务区（医院与监狱）及南迎宾拱门荷花湖畔公园。
 */
export const ISLAND_POINTS: ReadonlyArray<Point> = [
  [2520, 3060], // 0  西北肩
  [2880, 2940], // 1  西北湾北缘
  [3320, 2880], // 2  教堂北岬西肩
  [3760, 2860], // 3  教堂北岬正北
  [4200, 2870], // 4  北花园北岸
  [4660, 2900], // 5  北岸东段
  [5100, 2980], // 6  东北肩
  [5440, 3120], // 7  东北角
  [5640, 3340], // 8  东岸北段
  [5740, 3600], // 9  医院半岛东端
  [5760, 3880], // 10 东岸中北
  [5730, 4160], // 11 东岸中南
  [5680, 4440], // 12 监狱半岛东肩
  [5560, 4700], // 13 东南角
  [5320, 4900], // 14 东南湾
  [4960, 5020], // 15 南岸东段
  [4540, 5090], // 16 南岸中东
  [4100, 5120], // 17 南迎宾绿洲正南
  [3660, 5100], // 18 荷花湖畔南岸
  [3240, 5040], // 19 西南湖湾南缘
  [2860, 4900], // 20 西南角
  [2600, 4700], // 21 西岸南段
  [2440, 4440], // 22 西岸中南
  [2380, 4140], // 23 影院西岬南肩
  [2380, 3840], // 24 影院西岬北肩
  [2410, 3560], // 25 企业西岸
  [2450, 3300], // 26 西北岸
];

export interface IslandShape {
  readonly points: Point[];
  /** 轴对齐包围盒，供相机夹取、网格尺寸与快速包围筛使用 */
  readonly bounds: WorldRect;
}

const MUTABLE_POINTS: Point[] = ISLAND_POINTS.map(([x, y]) => [x, y]);

export const ISLAND: IslandShape = {
  points: MUTABLE_POINTS,
  bounds: polygonBounds(MUTABLE_POINTS),
};

/** 世界有效陆地包围盒：边界之外是密林外海（视觉环岛森林，逻辑不可通行） */
export const WORLD_BOUNDS: WorldRect = ISLAND.bounds;

/** 完全位于多边形岛屿内部的内接参考安全矩形 */
export const ISLAND_SAFE_RECT: WorldRect = {
  x: 2660,
  y: 3200,
  w: 2800,
  h: 1480,
};

/**
 * 某点（及可选半径净空）是否完全落在有机多边形陆地上：
 * - 先做包围盒 O(1) 快速剪枝（零堆分配）；
 * - 再用射线奇偶判点确认在岛内；
 * - 若 radius > 0，还要求距岛屿岸线至少保持 `radius` 净空。
 */
export function isOnLand(x: number, y: number, radius = 0): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(radius)) return false;
  const inset = radius > 0 ? radius : 0;
  const { x: bx, y: by, w, h } = WORLD_BOUNDS;
  if (w <= inset * 2 || h <= inset * 2) return false;
  if (x <= bx + inset || x >= bx + w - inset || y <= by + inset || y >= by + h - inset) {
    return false;
  }
  if (!pointInPolygon(x, y, MUTABLE_POINTS)) return false;
  if (inset <= 0) return true;
  return distanceSqToPolygon(x, y, MUTABLE_POINTS) > inset * inset;
}

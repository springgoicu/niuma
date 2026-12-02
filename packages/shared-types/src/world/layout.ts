/**
 * 静态世界布局：服务端碰撞、客户端渲染、小地图三方共用的唯一真相。
 */

import { BOARD_HEIGHT, BOARD_WIDTH } from '../board';
import { DIRECTION } from '../constants';
import { PointGrid, RectGrid } from './spatial-index';
import {
  distanceSqToPolygon,
  pointInPolygon,
  rectContains,
  rectExpanded,
  type Point,
  type WorldRect,
} from './geometry';
import { buildRibbon, type RibbonShape } from './ribbon';
import {
  ISLAND,
  ISLAND_POINTS,
  ISLAND_SAFE_RECT,
  ISLAND_SAND,
  WORLD_BOUNDS,
  isOnLand,
  type IslandShape,
} from './island';
import {
  BAMBOO_SHOOT_ZONES,
  BAMBOO_ZONES,
  FLOWER_FIELDS,
  GROVE_MIN_GAP,
  HERO_TREE_SPECS,
  HERO_TREE_TRUNK_RADIUS,
  TREE_MIN_GAP,
  TREE_SPECIES_COUNT,
  TREE_SPECIES_LIST,
  TREE_TRUNK_RADIUS,
  buildBotanicalLayout,
  type FlowerPatch,
  type GroveTheme,
  type TreeCluster,
  type TreeInstance,
  type TreeSpecies,
} from './botany';
import {
  AREA_LOGOS,
  BENCH_SEAT_OFFSET,
  BOSS_STATION,
  CAMPUS_BUILDINGS,
  CAMPUS_RECT,
  CAMPUS_SEATS,
  CAMPUS_SOLIDS,
  CINEMA_BOX_OFFICE,
  CINEMA_CONCESSION,
  CINEMA_LOBBY_SEATS,
  DOOR_PAVING,
  INDOOR_EXTRA_PROPS,
  JAIL_CELL_BAR_SOLIDS,
  JAIL_SEATS,
  JAIL_WARDEN_DESK,
  MEETING_PROPS,
  OFFICE_EXTRA_SEATS,
  OFFICE_LOUNGE_SEATS,
  OFFICE_PANTRY_BAR,
  OFFICE_RECEPTION,
  OFFICE_TEA_TABLE,
  THEATER_SEATS,
  WORK_PROPS,
  WORKSTATIONS,
  deskFootprint,
  propSolids,
  type BuildingSpec,
  type DeskInstance,
  type PropInstance,
  type SeatInstance,
  type SolidRect,
} from './campus';
import {
  CLINIC_ACCESS_PAVING,
  CLINIC_BEDS,
  CLINIC_COUNTER,
  CLINIC_EXTERIOR_RECT,
  CLINIC_FENCE_SOLIDS,
  CLINIC_RECT,
  CLINIC_WARD,
} from './clinic';
import { CHURCH_ACCESS_PAVING, CHURCH_PEWS, CHURCH_SOLIDS } from './church';
import {
  NIGHTCLUB_ACCESS_PAVING,
  NIGHTCLUB_BAR_COUNTER,
  NIGHTCLUB_BAR_STOOLS,
  NIGHTCLUB_DJ_BOOTH,
  NIGHTCLUB_DJ_SEAT,
  NIGHTCLUB_SOLIDS,
  NIGHTCLUB_VIP_SOFAS,
} from './nightclub';
import { EXTERIOR_BUILDING_LIST, EXTERIOR_BUILDINGS, sceneIdAt } from './interiors';
import {
  DISTRICTS,
  NAV_ARRIVALS,
  NAV_TARGETS,
  PLAZA_HOME,
  PLAZA_REGION_NAME,
  VENUES,
  districtAt,
  navName,
  venueAt,
  type DistrictId,
  type DistrictSpec,
  type NavTarget,
  type NavTargetId,
  type SceneKind,
  type VenueSpec,
} from './districts';

export {
  BENCH_SEAT_OFFSET,
  BOSS_STATION,
  CHAIR_GAP,
  CINEMA_BOX_OFFICE,
  CINEMA_CONCESSION,
  CINEMA_DECOR_ANCHORS,
  CINEMA_LOBBY_SEATS,
  DESK_H,
  DESK_W,
  HOME_THEATER,
  HOME_THEATER_DOOR_PAVING,
  INDOOR_EXTRA_PROPS,
  JAIL,
  JAIL_ANCHOR,
  JAIL_ANCHORS,
  JAIL_CELL_BAR_SOLIDS,
  OFFICE_TEA_TABLE,
  JAIL_DOOR,
  JAIL_DOOR_PAVING,
  JAIL_GUARD_POSTS,
  COMPANY_CORRIDOR,
  MEETING_ROOM,
  OFFICE_DECOR_ANCHORS,
  OFFICE_EXTRA_SEATS,
  OFFICE_PANTRY_BAR,
  OFFICE_RECEPTION,
  THEATER_SCREEN,
  THEATER_SEATS,
  THEATER_SPEAKERS,
  chairOffset,
  deskDepthOffset,
  deskFootprint,
  isSelfSolidProp,
  propSolid,
  propSolids,
  seatPose,
  workstation,
} from './campus';
export type {
  BuildingSpec,
  DeskInstance,
  PropInstance,
  SeatInstance,
  SolidRect,
  SolidKind,
  PropKind,
  SeatKind,
  Workstation,
} from './campus';

export {
  CLINIC_ACCESS_PAVING,
  CLINIC_BEDS,
  CLINIC_COUNTER,
  CLINIC_EXTERIOR_DROP,
  CLINIC_EXTERIOR_RECT,
  CLINIC_FENCE_SOLIDS,
  CLINIC_NURSE_LANE_X,
  CLINIC_NURSE_LANE_Y,
  CLINIC_RECT,
  CLINIC_REGION_RECT,
  CLINIC_RESPAWN_POINT,
  CLINIC_NURSE_SPOTS,
  CLINIC_NURSE_ROAM_SPOTS,
  CLINIC_AMBULANCE_SPOTS,
  CLINIC_DROP,
  CLINIC_VEHICLE_ENTRY,
  CLINIC_WARD,
  clinicBedSide,
} from './clinic';

export {
  DISTRICTS,
  NAV_ARRIVALS,
  NAV_TARGETS,
  PLAZA_HOME,
  PLAZA_REGION_NAME,
  VENUES,
  districtAt,
  navName,
  venueAt,
};
export type { DistrictId, DistrictSpec, NavTarget, NavTargetId, SceneKind, VenueSpec };

export { ISLAND, ISLAND_POINTS, ISLAND_SAFE_RECT, ISLAND_SAND, WORLD_BOUNDS, isOnLand };
export type { IslandShape };

export {
  BAMBOO_SHOOT_ZONES,
  BAMBOO_ZONES,
  FLOWER_FIELDS,
  GROVE_MIN_GAP,
  HERO_TREE_SPECS,
  HERO_TREE_TRUNK_RADIUS,
  TREE_MIN_GAP,
  TREE_SPECIES_COUNT,
  TREE_SPECIES_LIST,
  TREE_TRUNK_RADIUS,
};
export type { FlowerPatch, GroveTheme, TreeCluster, TreeInstance, TreeSpecies };

export interface LakeShape {
  points: Point[];
  rect: WorldRect;
}

export interface RegionSpec {
  name: string;
  rect: WorldRect;
}

export interface PlanterInstance {
  x: number;
  y: number;
}

export interface PathShape extends RibbonShape {
  readonly halfWidth: number;
}

export interface WorldLayout {
  plaza: WorldRect;
  plazaRadius: number;
  office: WorldRect;
  paths: PathShape[];
  lakes: LakeShape[];
  groves: TreeCluster[];
  looseTrees: TreeInstance[];
  flowerFields: FlowerPatch[];
  planters: PlanterInstance[];
  island: IslandShape;
  regions: RegionSpec[];
  districts: ReadonlyArray<DistrictSpec>;
  desks: DeskInstance[];
  seats: SeatInstance[];
  props: PropInstance[];
  solids: SolidRect[];
  buildings: BuildingSpec[];
  paved: WorldRect[];
}

export const WORLD_CENTER = { x: 4096, y: 4096 } as const;

export const PLAZA_RADIUS = 360;
/**
 * 广场石砖的视觉半径。
 *
 * `PLAZA_RADIUS` 是命名、导览与碰撞的口径，保持 360；铺装只画到 224，
 * 让草地包住广场。绘制层（terrain / venue-art / venue-lights）统一引用这个值，
 * 不要再各自写 `PLAZA_RADIUS - 36`，否则灯位与环线会落到草坪上。
 */
export const PLAZA_PAVING_RADIUS = 224;
export const PLAZA_CENTER = WORLD_CENTER;
const PLAZA: WorldRect = {
  x: PLAZA_CENTER.x - PLAZA_RADIUS,
  y: PLAZA_CENTER.y - PLAZA_RADIUS,
  w: PLAZA_RADIUS * 2,
  h: PLAZA_RADIUS * 2,
};

export const SPAWN_CENTER = { x: WORLD_CENTER.x, y: WORLD_CENTER.y } as const;
export const SPAWN_RADIUS = 56;

export const WELCOME_LANDMARKS = {
  arch: { x: PLAZA_CENTER.x, y: 4408, width: 320, height: 112 },
  directory: { x: 4310, y: 4460, width: 96, height: 120 },
} as const;

/**
 * 广场东北角的「牛马放假公告板」：与北侧灯笼串并排、出生点抬头可见。
 *
 * 单点定义：道具贴图（`props.ts` 的 bulletin）、底座碰撞、客户端靠近判定
 * 与测试全部从这里派生，不再各写一份坐标。位置依据：
 * - 距广场中心 297px：在 `PLAZA_RADIUS 360` 的导览范围内、铺装半径 224 之外的草坪；
 * - 牌面 4192–4272 × 3784–3832：与灯笼串（右缘 4151）留 41px，不挡任何路口；
 * - `PLAZA_RADIUS + 60` 内本就不种树，环外花带在 241px 处，牌面不会压到摆件。
 */
export const HOLIDAY_BOARD = {
  x: PLAZA_CENTER.x + 136,
  y: PLAZA_CENTER.y - 264,
  width: 80,
  height: 48,
} as const;

/** 牌面底座碰撞：只拦两条立柱的落地脚印，牌面本体留给深度排序遮挡 */
export const HOLIDAY_BOARD_SOLID: SolidRect = {
  kind: 'prop',
  x: HOLIDAY_BOARD.x - HOLIDAY_BOARD.width / 2,
  y: HOLIDAY_BOARD.y - 20,
  w: HOLIDAY_BOARD.width,
  h: 20,
};

/**
 * 靠近判定距离（到牌面矩形的距离，像素）。
 *
 * 88 让玩家站在环道北缘（y≈3918）就能看到互动提示，不必先踩上草坪；
 * 只用于客户端提示与 F 判定，服务端不关心这个值。
 */
export const HOLIDAY_BOARD_REACH = 88;

/**
 * 广场西北角的「牛马新闻」板：与东北角放假公告板成对角，出生点回头可见。
 *
 * 单点定义：道具贴图（`props.ts` 的 newsboard）、底座碰撞、客户端靠近判定
 * 与测试全部从这里派生。位置依据：
 * - 牌面中心距广场中心 ≈ 333px：在 `PLAZA_RADIUS 360` 的导览范围内、铺装半径 224 之外的草坪；
 * - 牌面 3912–4008 × 3736–3792：与北侧灯笼串（左缘 4041）留 33px，北侧路灯 (3980,3714)
 *   在牌面顶上方 22px，西北花箱 (3886, 3748，半径 12) 在牌面左侧外 26px；
 * - 底座 3772–3792 不压环道，且避开已下线牛马榜的历史回归点 (3960, 3824)；
 * - `PLAZA_RADIUS + 60` 内本就不种树，牌面不会压到摆件。
 */
export const NEWS_BOARD = {
  x: PLAZA_CENTER.x - 136,
  y: PLAZA_CENTER.y - 304,
  width: 96,
  height: 56,
} as const;

/** 牌面底座碰撞：只拦两根立柱的落地脚印，牌面本体留给深度排序遮挡 */
export const NEWS_BOARD_SOLID: SolidRect = {
  kind: 'prop',
  x: NEWS_BOARD.x - NEWS_BOARD.width / 2,
  y: NEWS_BOARD.y - 20,
  w: NEWS_BOARD.width,
  h: 20,
};

/**
 * 靠近判定距离（到牌面矩形的距离，像素）。
 *
 * 与 `HOLIDAY_BOARD_REACH` 同口径：站在环道北缘就能看到互动提示，
 * 不必先踩上草坪。只用于客户端提示与 F 判定，服务端不关心这个值。
 */
export const NEWS_BOARD_REACH = 88;

/**
 * 广场西南侧的「留声听歌台（广场听歌区）」：与东北角放假公告板、西北角牛马新闻板遥相呼应。
 *
 * 单点定义：道具贴图（`props.ts` 的 jukebox）、底座碰撞、客户端靠近判定
 * 与测试全部从这里派生。位置依据：
 * - 距广场中心 ≈ 296px：在 `PLAZA_RADIUS 360` 的导览范围内、铺装半径 224 之外的草坪；
 * - 远离西主干道（91px）、西南摊车（77px）、咖啡机（75px）与南侧迎宾拱门；
 * - `PLAZA_RADIUS + 60` 内不种树，不压任何道路多边形。
 */
export const PLAZA_MUSIC_ZONE = {
  x: PLAZA_CENTER.x - 256,
  y: PLAZA_CENTER.y + 148,
  width: 84,
  height: 56,
} as const;

/** 听歌台底座碰撞：只拦留声台与双音箱落地脚印，台顶留给深度排序遮挡 */
export const PLAZA_MUSIC_ZONE_SOLID: SolidRect = {
  kind: 'prop',
  x: PLAZA_MUSIC_ZONE.x - 38,
  y: PLAZA_MUSIC_ZONE.y - 18,
  w: 76,
  h: 18,
};

/** 靠近判定距离（到听歌台矩形的距离，像素）：只用于客户端提示与 F 判定 */
export const PLAZA_MUSIC_ZONE_REACH = 92;

/**
 * 广场东南角的「今日画板」：全服共用的 96×64 像素画布。
 *
 * 单点定义：道具贴图（`props.ts` 的 paintboard）、画纸动态纹理的落点、
 * 底座碰撞、客户端提示与服务端落笔校验全部从这里派生。
 * 位置依据：
 * - 东北 = 放假公告板、西北 = 牛马新闻板、西南 = 留声听歌台，东南是唯一空角；
 * - 牌面 4304–4416 × 4200–4296：距广场中心 331px，在铺装半径 224 之外、
 *   `PLAZA_RADIUS + 60` 的种树留白之内，不会压到树与环外花带；
 * - 与东侧售货机（4404,4190，精灵 4387–4421 × 4142–4190）、路灯（4478,4212）、
 *   花箱（4372,4372）与南迎宾拱门均不重叠；
 * - 牌面南侧 40px 站得住人，底座不压任何路面多边形。
 */
export const PLAZA_CANVAS_BOARD = {
  x: PLAZA_CENTER.x + 264,
  y: PLAZA_CENTER.y + 200,
  width: 112,
  height: 96,
} as const;

/**
 * 画纸在画板贴图内的局部矩形（左上角原点）。
 *
 * 贴图 112×96 = 10px 木框 + 96×64 画纸 + 22px 底托与立柱；
 * 世界内动态纹理与面板画布都按这个矩形对齐，1 格 = 1 世界像素。
 */
export const PLAZA_CANVAS_PAPER = {
  x: 8,
  y: 10,
  width: BOARD_WIDTH,
  height: BOARD_HEIGHT,
} as const;

/** 画纸所在的画板矩形：动态纹理与指针映射共用，避免各处再减一遍偏移 */
export const PLAZA_CANVAS_PAPER_RECT = {
  x: PLAZA_CANVAS_BOARD.x - PLAZA_CANVAS_BOARD.width / 2 + PLAZA_CANVAS_PAPER.x,
  y: PLAZA_CANVAS_BOARD.y - PLAZA_CANVAS_BOARD.height + PLAZA_CANVAS_PAPER.y,
  w: PLAZA_CANVAS_PAPER.width,
  h: PLAZA_CANVAS_PAPER.height,
} as const;

/** 画板底座碰撞：只拦落地的那一排立柱与底托，牌面留给深度排序遮挡 */
export const PLAZA_CANVAS_SOLID: SolidRect = {
  kind: 'prop',
  x: PLAZA_CANVAS_BOARD.x - PLAZA_CANVAS_BOARD.width / 2,
  y: PLAZA_CANVAS_BOARD.y - 20,
  w: PLAZA_CANVAS_BOARD.width,
  h: 20,
};

/**
 * 靠近判定距离（到牌面矩形的距离，像素）。
 *
 * 与公告板同口径：站在环道东南缘就能看到「按 F 画今日画板」，
 * 不必先踩上草坪。客户端用它出提示与 F 判定，服务端用同一个值校验落笔。
 */
export const PLAZA_CANVAS_REACH = 88;

/**
 * 玩家是否站在今日画板的互动范围内。
 *
 * 纯比较、零对象：服务端逐包校验与客户端 2Hz 提示共用同一份判定，
 * 两边不会出现「客户端能画、服务端丢包」的分裂。
 */
export function nearPlazaCanvas(x: number, y: number, reach = PLAZA_CANVAS_REACH): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const left = PLAZA_CANVAS_BOARD.x - PLAZA_CANVAS_BOARD.width / 2;
  const right = PLAZA_CANVAS_BOARD.x + PLAZA_CANVAS_BOARD.width / 2;
  const top = PLAZA_CANVAS_BOARD.y - PLAZA_CANVAS_BOARD.height;
  const dx = x < left ? left - x : x > right ? x - right : 0;
  const dy = y < top ? top - y : y > PLAZA_CANVAS_BOARD.y ? y - PLAZA_CANVAS_BOARD.y : 0;
  return dx * dx + dy * dy <= reach * reach;
}

/**
 * 广场正左（西侧）的「牛马园留言建议板」：广场第五块地标。
 *
 * 单点定义：道具贴图（`props.ts` 的 suggestionboard）、底座碰撞、
 * 客户端靠近判定与服务端提交校验全部从这里派生。
 *
 * 位置依据（正左方是西主干道路口，不能直接摆）：
 * - 东北 = 放假公告板、西北 = 牛马新闻板、西南 = 听歌台、东南 = 今日画板；
 *   正西方向 y∈[4040,4152] 是西主干道路面（首站 3876,4096、半宽 56），
 *   西北方向是半宽 48 的企业大道，两块路面之间只剩一条西侧草带；
 * - 牌面中心 (3780, 4030) 相对广场中心 `(-316, -66)`：正西偏北约 12°，
 *   距中心 ≈ 323px，在铺装半径 224 之外、`PLAZA_RADIUS 360` 之内，
 *   也在 `PLAZA_RADIUS + 60` 的种树留白之内，不会压到树丛；
 * - 牌面 3732–3828 × 3966–4030：与售货机精灵（右缘 3805、下缘 3960）
 *   留 6px 竖向净空，与路灯精灵（右缘 3721）留 11px；
 * - 底座 4010–4030 距西主干道北缘（该处 y≈4047）27px，四角都不压任何路面；
 * - 牌前 40px（4070）落在路缘上、可行走，玩家从西门进园就能顺手留言。
 */
export const SUGGESTION_BOARD = {
  x: PLAZA_CENTER.x - 316,
  y: PLAZA_CENTER.y - 66,
  width: 96,
  height: 64,
} as const;

/** 牌面底座碰撞：只拦落地的两条立柱与底托，牌面本体留给深度排序遮挡 */
export const SUGGESTION_BOARD_SOLID: SolidRect = {
  kind: 'prop',
  x: SUGGESTION_BOARD.x - SUGGESTION_BOARD.width / 2,
  y: SUGGESTION_BOARD.y - 20,
  w: SUGGESTION_BOARD.width,
  h: 20,
};

/**
 * 靠近判定距离（到牌面矩形的距离，像素）。
 *
 * 与另四块地标同口径：站在环道西缘就能看到「按 F 看留言建议板」，
 * 不必先踩上草坪。客户端用它出提示与 F 判定，服务端用同一个值校验提交。
 */
export const SUGGESTION_BOARD_REACH = 88;

/**
 * 玩家是否站在留言建议板的互动范围内。
 *
 * 纯比较、零对象：服务端逐包校验与客户端 2Hz 提示共用这一份判定，
 * 两边不会出现「客户端能提交、服务端拒绝」的分裂。
 */
export function nearSuggestionBoard(x: number, y: number, reach = SUGGESTION_BOARD_REACH): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const left = SUGGESTION_BOARD.x - SUGGESTION_BOARD.width / 2;
  const right = SUGGESTION_BOARD.x + SUGGESTION_BOARD.width / 2;
  const top = SUGGESTION_BOARD.y - SUGGESTION_BOARD.height;
  const dx = x < left ? left - x : x > right ? x - right : 0;
  const dy = y < top ? top - y : y > SUGGESTION_BOARD.y ? y - SUGGESTION_BOARD.y : 0;
  return dx * dx + dy * dy <= reach * reach;
}

export const TAIHU_ROCKS: ReadonlyArray<{ x: number; y: number; variant: number }> = [
  { x: PLAZA_CENTER.x + 438, y: 3960, variant: 0 },
  { x: PLAZA_CENTER.x - 438, y: 3960, variant: 1 },
];

const TAIHU_PROPS: PropInstance[] = TAIHU_ROCKS.map((rock) => ({
  kind: 'taihu',
  x: rock.x,
  y: rock.y,
  variant: rock.variant,
}));

export interface LanternPost {
  readonly x: number;
  readonly hangTop: number;
  readonly depthY: number;
}

export const ARCH_LANTERN_POSTS: ReadonlyArray<LanternPost> = [
  {
    x: WELCOME_LANDMARKS.arch.x - WELCOME_LANDMARKS.arch.width / 2 + 6,
    hangTop: WELCOME_LANDMARKS.arch.y - WELCOME_LANDMARKS.arch.height + 24,
    depthY: WELCOME_LANDMARKS.arch.y,
  },
  {
    x: WELCOME_LANDMARKS.arch.x + WELCOME_LANDMARKS.arch.width / 2 - 6,
    hangTop: WELCOME_LANDMARKS.arch.y - WELCOME_LANDMARKS.arch.height + 24,
    depthY: WELCOME_LANDMARKS.arch.y,
  },
];

export interface DoorPlaque {
  readonly id: string;
  readonly text: string;
  readonly x: number;
  readonly depthY: number;
}

export const FALLBACK_REGION = '园区野地';

export function isOnPlaza(x: number, y: number): boolean {
  const dx = x - PLAZA_CENTER.x;
  const dy = y - PLAZA_CENTER.y;
  return dx * dx + dy * dy <= PLAZA_RADIUS * PLAZA_RADIUS;
}

export const PATH_MAIN_HALF_WIDTH = 56;
export const PATH_BRANCH_HALF_WIDTH = 48;

/**
 * 站点加密：相邻站点超过 60px 就线性插值补点。
 * 遮罩轮廓与 ribbon 都用这条更密的折线，斜路边缘不会再出现大段直线拼接的折角。
 */
function densifyStations(stations: ReadonlyArray<Point>, maxStep = 60): Point[] {
  const out: Point[] = [stations[0]!];
  for (let i = 1; i < stations.length; i += 1) {
    const a = stations[i - 1]!;
    const b = stations[i]!;
    const distance = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.ceil(distance / maxStep));
    for (let k = 1; k <= steps; k += 1) {
      const t = k / steps;
      out.push([Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t)]);
    }
  }
  return out;
}

function buildPath(stations: ReadonlyArray<Point>, halfWidth: number): PathShape {
  return { ...buildRibbon(densifyStations(stations), halfWidth), halfWidth };
}

/**
 * 8 条全连通有机缓弯暖沙路网：
 * - 0 西主干道：广场西门 → 星光电影院门前广场；
 * - 1 东主干道：广场东门 → 服务区东大道；
 * - 2 西北企业大道：广场西北 → 企业大楼前庭；
 * - 3 西区联络街：企业大道 → 西主干道（西区两点无需绕广场）；
 * - 4 北圣殿步道：广场正北 → 哥特教堂石阶前庭；
 * - 5 圣殿西连径：教堂前庭 → 西北企业大道；
 * - 6 东北医院支路：东主干道 → 医院急救前庭；
 * - 7 东南监狱支路：东主干道 → 监狱南侧正门广场；
 * - 8 南迎宾湖畔大道：广场正南 → 迎宾拱门 → 西南荷花湖东岸观景台。
 */
const PATHS: PathShape[] = [
  // 0 西主干道
  buildPath(
    [
      [3876, 4096],
      [3720, 4106],
      [3520, 4118],
      [3300, 4112],
      [3060, 4096],
      [2840, 4086],
    ],
    PATH_MAIN_HALF_WIDTH,
  ),
  // 1 东主干道
  buildPath(
    [
      [4316, 4096],
      [4480, 4092],
      [4660, 4082],
      [4860, 4072],
      [5060, 4076],
      [5230, 4082],
    ],
    PATH_MAIN_HALF_WIDTH,
  ),
  // 2 西北企业大道
  buildPath(
    [
      [3940, 3940],
      [3850, 3856],
      [3720, 3756],
      [3560, 3676],
      [3380, 3618],
      [3220, 3592],
      [3130, 3588],
    ],
    PATH_BRANCH_HALF_WIDTH,
  ),
  // 3 西区联络街
  buildPath(
    [
      [3320, 3612],
      [3342, 3740],
      [3342, 3920],
      [3300, 4112],
    ],
    44,
  ),
  // 4 北圣殿步道
  buildPath(
    [
      [4096, 3876],
      [4096, 3714],
      [4046, 3576],
      [3910, 3476],
      [3776, 3424],
      [3680, 3412],
    ],
    PATH_BRANCH_HALF_WIDTH,
  ),
  // 5 圣殿西连径
  buildPath(
    [
      [3680, 3416],
      [3636, 3546],
      [3560, 3676],
    ],
    44,
  ),
  // 6 东北医院支路
  buildPath(
    [
      [5060, 4076],
      [5160, 4032],
      [5222, 3972],
      [5230, 3912],
    ],
    PATH_BRANCH_HALF_WIDTH,
  ),
  // 7 东南监狱支路（沿监狱西缘缓弯南下接门前广场）
  buildPath(
    [
      [4660, 4082],
      [4676, 4220],
      [4716, 4372],
      [4800, 4480],
      [4920, 4492],
    ],
    PATH_BRANCH_HALF_WIDTH,
  ),
  // 8 南迎宾湖畔大道（穿过迎宾拱门直通荷花湖畔）
  buildPath(
    [
      [4096, 4316],
      [4096, 4480],
      [4096, 4640],
      [4000, 4750],
      [3850, 4784],
      [3720, 4756],
    ],
    PATH_MAIN_HALF_WIDTH,
  ),
  // 9 东北夜店支路（东主干道北延直达夜店霓虹前庭）
  buildPath(
    [
      [4660, 4082],
      [4672, 3900],
      [4684, 3710],
      [4688, 3504],
    ],
    PATH_BRANCH_HALF_WIDTH,
  ),
];

export const LAKE_SHORE = 22;
/**
 * 荷花湖：放在广场西南宽敞绿地上，避开西主干道与南湖畔大道（>110px 净空）。
 * 采用 10 顶点不规则有机轮廓，配合 `LAKE_SHORE` 细沙岸呈现自然水塘。
 */
const LAKES: LakeShape[] = [
  {
    points: [
      [3200, 4630],
      [3230, 4750],
      [3320, 4830],
      [3440, 4840],
      [3550, 4790],
      [3610, 4690],
      [3600, 4570],
      [3520, 4490],
      [3390, 4480],
      [3270, 4530],
    ],
    rect: { x: 3200, y: 4480, w: 410, h: 360 },
  },
];

/** 导览场所门牌：主地图 4 栋建筑门前小牌匾 */
export const DOOR_PLAQUES: ReadonlyArray<DoorPlaque> = [
  {
    id: 'office',
    text: '企业大楼',
    x: EXTERIOR_BUILDINGS.office.doorTrigger.x + EXTERIOR_BUILDINGS.office.doorTrigger.w + 96,
    depthY: EXTERIOR_BUILDINGS.office.rect.y + EXTERIOR_BUILDINGS.office.rect.h + 46,
  },
  {
    id: 'cinema',
    text: '电影院',
    x: EXTERIOR_BUILDINGS.cinema.doorTrigger.x + EXTERIOR_BUILDINGS.cinema.doorTrigger.w + 96,
    depthY: EXTERIOR_BUILDINGS.cinema.rect.y + EXTERIOR_BUILDINGS.cinema.rect.h + 46,
  },
  {
    id: 'hospital',
    text: '医院',
    x: EXTERIOR_BUILDINGS.hospital.doorTrigger.x + EXTERIOR_BUILDINGS.hospital.doorTrigger.w + 96,
    depthY: EXTERIOR_BUILDINGS.hospital.rect.y + EXTERIOR_BUILDINGS.hospital.rect.h + 46,
  },
  {
    id: 'prison',
    text: '监狱',
    x: EXTERIOR_BUILDINGS.prison.doorTrigger.x + EXTERIOR_BUILDINGS.prison.doorTrigger.w + 96,
    depthY: EXTERIOR_BUILDINGS.prison.rect.y + EXTERIOR_BUILDINGS.prison.rect.h + 46,
  },
  {
    id: 'church',
    text: '教堂',
    x: EXTERIOR_BUILDINGS.church.doorTrigger.x + EXTERIOR_BUILDINGS.church.doorTrigger.w + 96,
    depthY: EXTERIOR_BUILDINGS.church.rect.y + EXTERIOR_BUILDINGS.church.rect.h + 46,
  },
  {
    id: 'nightclub',
    text: '夜店',
    x: EXTERIOR_BUILDINGS.nightclub.doorTrigger.x + EXTERIOR_BUILDINGS.nightclub.doorTrigger.w + 96,
    depthY: EXTERIOR_BUILDINGS.nightclub.rect.y + EXTERIOR_BUILDINGS.nightclub.rect.h + 46,
  },
];

/** 水面判定：只有荷叶塘内部算水；`materialAt` 与碰撞共用这一份 */
export function isWaterAt(x: number, y: number): boolean {
  for (const lake of LAKES) {
    if (!rectContains(lake.rect, x, y)) continue;
    if (pointInPolygon(x, y, lake.points)) return true;
  }
  return false;
}

export function isWadingAt(x: number, y: number): boolean {
  return isWaterAt(x, y);
}

/** 企业大楼正门前庭铺装（紧接大楼南缘，与西北支路自然衔接） */
export const COMPANY_FORECOURT: WorldRect = {
  x: EXTERIOR_BUILDINGS.office.rect.x - 16,
  y: EXTERIOR_BUILDINGS.office.rect.y + EXTERIOR_BUILDINGS.office.rect.h - 8,
  w: EXTERIOR_BUILDINGS.office.rect.w + 32,
  h: 112,
};
/** 医院门前暖砂岩救护前庭 */
export const HOSPITAL_FORECOURT: WorldRect = {
  x: EXTERIOR_BUILDINGS.hospital.rect.x - 24,
  y: EXTERIOR_BUILDINGS.hospital.rect.y + EXTERIOR_BUILDINGS.hospital.rect.h - 12,
  w: EXTERIOR_BUILDINGS.hospital.rect.w + 48,
  h: 168,
};
/** 监狱门前暖褐花岗岩坪 */
export const PRISON_FORECOURT: WorldRect = {
  x: EXTERIOR_BUILDINGS.prison.rect.x - 24,
  y: EXTERIOR_BUILDINGS.prison.rect.y + EXTERIOR_BUILDINGS.prison.rect.h - 12,
  w: EXTERIOR_BUILDINGS.prison.rect.w + 48,
  h: 148,
};
/** @deprecated 旧服务广场整框已拆分为 HOSPITAL_FORECOURT 与 PRISON_FORECOURT，中间绿地恢复野花与树丛 */
export const SERVICE_SQUARE: WorldRect = { x: 4580, y: 3580, w: 890, h: 930 };

const REGIONS: RegionSpec[] = [
  ...VENUES.map((spec) => ({ name: spec.name, rect: spec.rect })),
  { name: PLAZA_REGION_NAME, rect: rectExpanded(PLAZA, 120) },
  ...DISTRICTS.flatMap((spec) => spec.rects.map((rect) => ({ name: spec.name, rect }))),
];

export const PLANTER_RADIUS = 12;

const PLANTERS: PlanterInstance[] = [
  { x: 3886, y: 3748 },
  { x: 4372, y: 3820 },
  { x: 3820, y: 4372 },
  { x: 4372, y: 4372 },
  { x: 2960, y: 4186 },
  { x: 2720, y: 4186 },
  { x: 5340, y: 3980 },
  { x: 5200, y: 4212 },
  { x: 4030, y: 3430 },
  { x: 3800, y: 4680 },
];

const HUB_PROPS: PropInstance[] = [
  { kind: 'vending', x: 3788, y: 3960 },
  { kind: 'coffee', x: 4404, y: 3960 },
  { kind: 'coffee', x: 3788, y: 4190 },
  { kind: 'vending', x: 4404, y: 4190 },
  { kind: 'lamp', x: 3980, y: 3714 },
  { kind: 'lamp', x: 4212, y: 3714 },
  { kind: 'lamp', x: 3980, y: 4478 },
  { kind: 'lamp', x: 4212, y: 4478 },
  { kind: 'lamp', x: 3714, y: 3980 },
  { kind: 'lamp', x: 3714, y: 4212 },
  { kind: 'lamp', x: 4478, y: 3980 },
  { kind: 'lamp', x: 4478, y: 4212 },
  // 放假倒计时公告板：坐标由 `HOLIDAY_BOARD` 单点给出，贴图走 props.ts 的 bulletin 画法
  { kind: 'bulletin', x: HOLIDAY_BOARD.x, y: HOLIDAY_BOARD.y },
  // 牛马新闻板：坐标由 `NEWS_BOARD` 单点给出，贴图走 props.ts 的 newsboard 画法
  { kind: 'newsboard', x: NEWS_BOARD.x, y: NEWS_BOARD.y },
  // 广场听歌区（留声听歌台）：坐标由 `PLAZA_MUSIC_ZONE` 单点给出，贴图走 props.ts 的 jukebox 画法
  { kind: 'jukebox', x: PLAZA_MUSIC_ZONE.x, y: PLAZA_MUSIC_ZONE.y },
  // 今日画板：坐标由 `PLAZA_CANVAS_BOARD` 单点给出，贴图走 props.ts 的 paintboard 画法
  { kind: 'paintboard', x: PLAZA_CANVAS_BOARD.x, y: PLAZA_CANVAS_BOARD.y },
  // 牛马园留言建议板：坐标由 `SUGGESTION_BOARD` 单点给出，贴图走 props.ts 的 suggestionboard 画法
  { kind: 'suggestionboard', x: SUGGESTION_BOARD.x, y: SUGGESTION_BOARD.y },
];

const ROAD_PROPS: PropInstance[] = [
  { kind: 'lamp', x: 3420, y: 4026 },
  { kind: 'lamp', x: 3030, y: 4168 },
  { kind: 'lamp', x: 2640, y: 4096 },
  { kind: 'lamp', x: 5000, y: 3980 },
  { kind: 'lamp', x: 5000, y: 4176 },
  { kind: 'lamp', x: 4796, y: 4380 },
  { kind: 'lamp', x: 3910, y: 3556 },
  { kind: 'lamp', x: 3740, y: 4656 },
];

/**
 * 出生点广场摆件的碰撞体（与切图坐标对齐）。
 *
 * 依据 y-sort 的通行做法：**碰撞只取物件落地的那一块**，不是整张精灵矩形。
 * 长椅/花坛这类有高度的东西，碰撞盒压在脚底线上，上半身留给遮挡排序。
 * 坐标来自 `public/ai/plaza/parts/instances.json`（中心点），这里换算成脚印矩形。
 */
const PLAZA_PART_SOLIDS: SolidRect[] = [
  // 长椅 ×2：只拦北侧高靠背窄条（y=3935），正面座面与前方留空，玩家能从南侧走到椅前坐下
  { kind: 'prop', x: 3975, y: 3935, w: 52, h: 8 },
  { kind: 'prop', x: 4165, y: 3935, w: 52, h: 8 },
  // 路灯 ×2：杆底座，与 terrain.ts addPlaza 的底边中心对齐
  { kind: 'prop', x: 3949, y: 3961, w: 8, h: 8 },
  { kind: 'prop', x: 4242, y: 3961, w: 8, h: 8 },
  // 花坛 ×3：收紧到花坛石沿底座脚印（避开精灵底部 9px 透明/地面投影留白）
  { kind: 'prop', x: 3980, y: 4017, w: 52, h: 22 },
  { kind: 'prop', x: 4164, y: 4017, w: 52, h: 22 },
  { kind: 'prop', x: 4153, y: 4155, w: 52, h: 22 },
  // 喷泉：贴合石池底座（避开精灵底部 10px 留白，覆盖完整东西石沿）
  { kind: 'prop', x: 3968, y: 4155, w: 68, h: 30 },
];

const DESKS: DeskInstance[] = WORKSTATIONS.map((station) => station.desk);

const DESK_SOLIDS: SolidRect[] = DESKS.map((desk) => {
  const { w, h } = deskFootprint(desk.facing);
  return { kind: 'desk', x: desk.x - w / 2, y: desk.y - h / 2, w, h };
});

/**
 * 广场两张户外长椅的家具锚点：`x` 为长椅中心，`seatY` 为座面纵向锚点
 * （面朝南、椅背在北侧，座面在长椅精灵底边之上 12px）。
 *
 * 家具由 `PropsView` 按此各画一张：一张长椅有两个座位槽位，
 * 不能按座位循环重复绘制，否则同一处长椅会被叠画两次。
 */
export const PLAZA_BENCHES = [
  { group: 'plaza-bench-1', x: 4000.8, seatY: 3957.3 },
  { group: 'plaza-bench-2', x: 4191.2, seatY: 3957.3 },
] as const;

/** 广场长椅座位组前缀：同一张长椅的左右坐点共享 `<前缀>-<序号>` */
export const PLAZA_BENCH_GROUP_PREFIX = 'plaza-bench';

/** 同一张长椅左右两个坐点相对长椅中心的横向偏移（两点间距 24px，仍在 56px 座面内） */
export const PLAZA_BENCH_SEAT_DX = 12;

/**
 * 广场长椅的**左**坐点：占用 `SEAT_DRAFTS` 的两个既有槽位（seatId 3、4 保持不变）。
 * 右坐点见 `PLAZA_BENCH_PARTNER_SEATS`，追加在 `SEATS` 末尾，既有座位编号零漂移。
 */
const PLAZA_BENCH_SEATS = PLAZA_BENCHES.map((bench) => ({
  x: bench.x - PLAZA_BENCH_SEAT_DX,
  y: bench.seatY,
  facing: DIRECTION.Down,
  kind: 'bench' as const,
  desk: -1,
  group: bench.group,
}));

const SEAT_DRAFTS: Array<Omit<SeatInstance, 'id'>> = [
  ...WORKSTATIONS.map((station, index) => ({ ...station.seat, kind: 'chair' as const, desk: index })),
  ...PLAZA_BENCH_SEATS,
  // 会议室座椅保留各自围桌朝向（上排朝南、下排朝北、左右端朝内）
  ...CAMPUS_SEATS.map((seat) => ({ ...seat, desk: -1 })),
  ...THEATER_SEATS.map((seat) => ({ ...seat, desk: -1 })),
];

export const SIT_RANGE = 22;

export function seatById(id: number): SeatInstance | undefined {
  if (!Number.isInteger(id) || id < 1 || id > SEATS.length) return undefined;
  return SEATS[id - 1];
}

export const WORK_DESK_SEAT_IDS: ReadonlyArray<number> = WORKSTATIONS.map((_, index) => index + 1);

export function isWorkDeskSeat(seatId: number): boolean {
  return Number.isInteger(seatId) && seatId >= 1 && seatId <= WORKSTATIONS.length;
}

export function workDeskIndexOfSeat(seatId: number): number {
  return isWorkDeskSeat(seatId) ? seatId - 1 : -1;
}

interface SeatQueryCtx {
  x: number;
  y: number;
  isFree: (seatId: number) => boolean;
  accept?: (seat: SeatInstance) => boolean;
  best: SeatInstance | undefined;
  bestDistance: number;
}

const SEAT_QUERY: SeatQueryCtx = {
  x: 0,
  y: 0,
  isFree: () => false,
  accept: undefined,
  best: undefined,
  bestDistance: 0,
};

function segmentHitsExpandedRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rect: WorldRect,
  margin = 2,
): boolean {
  const minX = rect.x - margin;
  const maxX = rect.x + rect.w + margin;
  const minY = rect.y - margin;
  const maxY = rect.y + rect.h + margin;
  const dx = x2 - x1;
  const dy = y2 - y1;
  let t0 = 0.08;
  let t1 = 0.92;
  if (Math.abs(dx) < 1e-6) {
    if (x1 < minX || x1 > maxX) return false;
  } else {
    const inv = 1 / dx;
    let ta = (minX - x1) * inv;
    let tb = (maxX - x1) * inv;
    if (ta > tb) {
      const tmp = ta;
      ta = tb;
      tb = tmp;
    }
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
    if (t0 > t1) return false;
  }
  if (Math.abs(dy) < 1e-6) {
    if (y1 < minY || y1 > maxY) return false;
  } else {
    const inv = 1 / dy;
    let ta = (minY - y1) * inv;
    let tb = (maxY - y1) * inv;
    if (ta > tb) {
      const tmp = ta;
      ta = tb;
      tb = tmp;
    }
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
    if (t0 > t1) return false;
  }
  return t0 <= t1;
}

/**
 * 现实入座可达性校验（双端共用，Zero-GC）：
 * 1. 同场景且未隔墙/隔桌/隔大型柜台（排除极近距离已落座重合）；
 * 2. 禁止从朝南高背沙发/长椅的靠背正后方穿背入座；
 * 3. 电影院阶梯座椅禁止跨排翻越椅背跳坐。
 */
export function canReachSeat(fromX: number, fromY: number, seat: SeatInstance): boolean {
  if (!Number.isFinite(fromX) || !Number.isFinite(fromY)) return false;
  if (sceneIdAt(fromX, fromY) !== sceneIdAt(seat.x, seat.y)) return false;
  if (Math.hypot(seat.x - fromX, seat.y - fromY) <= 4) return true;
  if ((seat.kind === 'couch' || seat.kind === 'bench') && seat.facing === DIRECTION.Down && fromY < seat.y - 14) {
    return false;
  }
  if (seat.kind === 'cinema' && Math.abs(fromY - seat.y) > 42) {
    return false;
  }
  for (let i = 0; i < SEAT_BLOCKING_SOLIDS.length; i += 1) {
    if (segmentHitsExpandedRect(fromX, fromY, seat.x, seat.y, SEAT_BLOCKING_SOLIDS[i]!)) {
      return false;
    }
  }
  return true;
}

function visitNearestSeat(seat: SeatInstance, distance: number, ctx: SeatQueryCtx): void {
  if (distance > ctx.bestDistance) return;
  if (ctx.accept && !ctx.accept(seat)) return;
  if (!canReachSeat(ctx.x, ctx.y, seat)) return;
  if (!ctx.isFree(seat.id)) return;
  if (distance < ctx.bestDistance || !ctx.best || seat.id > ctx.best.id) {
    ctx.best = seat;
    ctx.bestDistance = distance;
  }
}

export function findNearestSeat(
  x: number,
  y: number,
  isFree: (seatId: number) => boolean,
  range: number = SIT_RANGE,
  accept?: (seat: SeatInstance) => boolean,
): SeatInstance | undefined {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(range) || range < 0) {
      return undefined;
    }
    SEAT_QUERY.x = x;
    SEAT_QUERY.y = y;
    SEAT_QUERY.isFree = isFree;
    SEAT_QUERY.accept = accept;
    SEAT_QUERY.best = undefined;
    SEAT_QUERY.bestDistance = range * range;
    SEAT_GRID.queryRadius(x, y, range, visitNearestSeat, SEAT_QUERY);
    const result = SEAT_QUERY.best;
    SEAT_QUERY.accept = undefined;
    SEAT_QUERY.best = undefined;
    return result;
  }

  const HUB_SOLIDS: SolidRect[] = [
    // 迎宾拱门：只拦两根立柱底脚，门楣背后与门洞中央均可正常走过
    {
      kind: 'prop',
      x: WELCOME_LANDMARKS.arch.x - WELCOME_LANDMARKS.arch.width / 2 + 10,
      y: WELCOME_LANDMARKS.arch.y - 16,
      w: 18,
      h: 14,
    },
    {
      kind: 'prop',
      x: WELCOME_LANDMARKS.arch.x + WELCOME_LANDMARKS.arch.width / 2 - 28,
      y: WELCOME_LANDMARKS.arch.y - 16,
      w: 18,
      h: 14,
    },
    // 指路牌：只拦立柱底脚，牌面背后留给深度排序遮挡
    {
      kind: 'prop',
      x: WELCOME_LANDMARKS.directory.x - 8,
      y: WELCOME_LANDMARKS.directory.y - 14,
      w: 16,
      h: 14,
    },
    // 放假公告板底座：与道具同一份坐标派生，只拦落地的两条立柱
    { ...HOLIDAY_BOARD_SOLID },
    // 牛马新闻板底座：同样只拦落地的两条立柱
    { ...NEWS_BOARD_SOLID },
    // 广场听歌区留声台底座：只拦台体落地脚印
    { ...PLAZA_MUSIC_ZONE_SOLID },
    // 今日画板底座：只拦底托与立柱，牌面本体留给深度排序遮挡
    { ...PLAZA_CANVAS_SOLID },
    // 留言建议板底座：同样只拦落地的两条立柱与底托
    { ...SUGGESTION_BOARD_SOLID },
    // 户外景观长椅北侧高靠背窄条：防止从背面穿模，正面入座与站起畅通
    { kind: 'prop', x: 3410 - 26, y: 4426 - 22, w: 52, h: 8 },
    { kind: 'prop', x: 3960 - 26, y: 3630 - 22, w: 52, h: 8 },
  ];

  /** 医院室内咖啡机与装饰（候诊长椅通过 BENCH_SEATS 统一走座椅管线，避免重影） */
  const HOSPITAL_PROPS: PropInstance[] = [
    // 咖啡机挪至西墙便民饮品角，腾出导诊台/取药窗口正前方站位
    { kind: 'coffee', x: CLINIC_RECT.x + 44, y: CLINIC_RECT.y + 132 },
    { kind: 'cooler', x: CLINIC_RECT.x + 48, y: CLINIC_RECT.y + 412 },
    { kind: 'plant', x: CLINIC_RECT.x + 530, y: CLINIC_RECT.y + 412 },
    { kind: 'plant', x: CLINIC_RECT.x + 30, y: CLINIC_RECT.y + 34 },
  ];

  const PROPS: PropInstance[] = [
    ...HUB_PROPS,
    ...ROAD_PROPS,
    ...MEETING_PROPS,
    ...WORK_PROPS,
    ...INDOOR_EXTRA_PROPS,
    ...HOSPITAL_PROPS,
    ...AREA_LOGOS,
    ...TAIHU_PROPS,
  ];

  const BENCH_SEATS: SeatInstance[] = [
    ...PROPS.filter((prop) => prop.kind === 'bench').map((prop, index) => ({
      id: SEAT_DRAFTS.length + index + 1,
      x: prop.x,
      y: prop.y + BENCH_SEAT_OFFSET,
      facing: DIRECTION.Down,
      kind: 'bench' as const,
      desk: -1,
    })),
    {
      id: SEAT_DRAFTS.length + PROPS.filter((prop) => prop.kind === 'bench').length + 1,
      x: CLINIC_RECT.x + 92,
      y: CLINIC_RECT.y + 308,
      facing: DIRECTION.Down,
      kind: 'bench' as const,
      desk: -1,
    },
  ];

  const CLINIC_SEATS: SeatInstance[] = CLINIC_BEDS.map((bed, index) => ({
    id: SEAT_DRAFTS.length + BENCH_SEATS.length + index + 1,
    x: bed.x + bed.w / 2,
    y: bed.y + bed.h / 2,
    facing: DIRECTION.Right,
    kind: 'bed',
    desk: -1,
  }));

  export const CLINIC_BED_SEAT_IDS = CLINIC_SEATS.map((seat) => seat.id);

  const CLINIC_SOLIDS: SolidRect[] = [
    { kind: 'desk', x: CLINIC_COUNTER.x, y: CLINIC_COUNTER.y, w: CLINIC_COUNTER.w, h: CLINIC_COUNTER.h },
    // 医院候诊长椅北侧靠背窄条：拦住从靠背背后穿模，正面与座面畅通可入座
    { kind: 'prop', x: CLINIC_RECT.x + 92 - 26, y: CLINIC_RECT.y + 308 - 22, w: 52, h: 8 },
    // 病床首尾护栏改为 prop（跳过 PropsView 的灰白块填充，由 ClinicView 精细绘制）
    ...CLINIC_BEDS.flatMap((bed) => [
      { kind: 'prop' as const, x: bed.x - 4, y: bed.y, w: 10, h: bed.h },
      { kind: 'prop' as const, x: bed.x + bed.w - 6, y: bed.y, w: 10, h: bed.h },
    ]),
    // 输液架底座与处置推车：细杆也算障碍，免得人从架子里穿过去
    ...CLINIC_WARD.ivStands.map((stand) => ({
      kind: 'prop' as const,
      x: stand.x - 4,
      y: stand.y - 6,
      w: 8,
      h: 14,
    })),
    {
      kind: 'prop' as const,
      x: CLINIC_WARD.medCart.x - 16,
      y: CLINIC_WARD.medCart.y - 8,
      w: 32,
      h: 18,
    },
    // 东墙病历柜：落地柜取柜身下半脚印，柜顶小件让深度排序自然遮挡
    {
      kind: 'prop' as const,
      x: CLINIC_WARD.cabinet.x + 1,
      y: CLINIC_WARD.cabinet.y + 10,
      w: CLINIC_WARD.cabinet.w - 2,
      h: CLINIC_WARD.cabinet.h - 12,
    },
    // 西墙自助挂号缴费机与身高血压仪
    {
      kind: 'prop' as const,
      x: CLINIC_WARD.kiosk.x - 10,
      y: CLINIC_WARD.kiosk.y - 10,
      w: 20,
      h: 20,
    },
    {
      kind: 'prop' as const,
      x: CLINIC_WARD.scale.x - 10,
      y: CLINIC_WARD.scale.y - 10,
      w: 20,
      h: 20,
    },
    // 东南全科问诊台
    {
      kind: 'prop' as const,
      x: CLINIC_WARD.doctorDesk.x,
      y: CLINIC_WARD.doctorDesk.y,
      w: CLINIC_WARD.doctorDesk.w,
      h: CLINIC_WARD.doctorDesk.h,
    },
  ];

  /**
   * 候诊椅座位：追加在 SEATS 末尾，id 接在全部既有座位之后——
   * 不动 BENCH_SEATS / CLINIC_SEATS 的编号，床位 id 与护理走位零影响。
   */
  const CLINIC_CHAIR_BASE_ID =
    SEAT_DRAFTS.length +
    BENCH_SEATS.length +
    CLINIC_SEATS.length +
    OFFICE_LOUNGE_SEATS.length +
    JAIL_SEATS.length;

  const CLINIC_CHAIR_SEATS: SeatInstance[] = CLINIC_WARD.chairs.map((chair, index) => ({
    id: CLINIC_CHAIR_BASE_ID + index + 1,
    x: chair.x,
    y: chair.y,
    facing: DIRECTION.Up,
    kind: 'chair' as const,
    desk: -1,
  }));

  /** 追加座位（问诊椅 + 企业大楼茶歇圆凳/前台椅 + 影院大堂沙发 + 老板来访椅/患者凳/狱警值班椅） */
  const EXTRA_BASE_ID = CLINIC_CHAIR_BASE_ID + CLINIC_CHAIR_SEATS.length;
  const CLINIC_CONSULT_SEAT_ID = EXTRA_BASE_ID + 1;
  const EXTRA_TAIL_BASE_ID = EXTRA_BASE_ID + 1 + OFFICE_EXTRA_SEATS.length + CINEMA_LOBBY_SEATS.length;
  const APPENDED_SEATS: SeatInstance[] = [
    {
      id: CLINIC_CONSULT_SEAT_ID,
      x: CLINIC_WARD.doctorSeat.x,
      y: CLINIC_WARD.doctorSeat.y,
      facing: DIRECTION.Down,
      kind: 'chair',
      desk: -1,
    },
    ...OFFICE_EXTRA_SEATS.map((seat, index) => ({
      id: EXTRA_BASE_ID + 2 + index,
      desk: -1,
      ...seat,
    })),
    ...CINEMA_LOBBY_SEATS.map((seat, index) => ({
      id: EXTRA_BASE_ID + 2 + OFFICE_EXTRA_SEATS.length + index,
      desk: -1,
      ...seat,
    })),
    // 59: 老板室对向来访椅（坐老板桌南侧朝北面对老板）
    {
      id: EXTRA_TAIL_BASE_ID + 1,
      x: BOSS_STATION.desk.x,
      y: BOSS_STATION.desk.y + 44,
      facing: DIRECTION.Up,
      kind: 'chair',
      desk: -1,
    },
    // 60: 医院全科患者问诊凳（坐问诊台南侧朝北面对医生）
    {
      id: EXTRA_TAIL_BASE_ID + 2,
      x: CLINIC_WARD.patientSeat.x,
      y: CLINIC_WARD.patientSeat.y,
      facing: DIRECTION.Up,
      kind: 'stool',
      desk: -1,
    },
    // 61: 监狱西南值班狱警椅（坐登记台北侧朝南值守）
    {
      id: EXTRA_TAIL_BASE_ID + 3,
      x: JAIL_WARDEN_DESK.x + JAIL_WARDEN_DESK.w / 2,
      y: JAIL_WARDEN_DESK.y - 18,
      facing: DIRECTION.Down,
      kind: 'chair',
      desk: -1,
    },
  ];

  /**
   * 教堂长椅座位：追加在全部既有座位之后，id 不重排。
   * 长椅朝北面向祭坛，玩家从中央通道横向走入即可入座。
   */
  const CHURCH_SEAT_BASE_ID = EXTRA_TAIL_BASE_ID + 4;
  const CHURCH_SEATS: SeatInstance[] = CHURCH_PEWS.flatMap((pew) => pew.seats).map(
    (point, index) => ({
      id: CHURCH_SEAT_BASE_ID + index,
      x: point.x,
      y: point.y,
      facing: DIRECTION.Up,
      kind: 'bench' as const,
      desk: -1,
    }),
  );

  /** 户外公园观景长椅（严格追加在 SEATS 最末尾，保证既有 1..77 座位 ID 零漂移） */
  const OUTDOOR_PARK_SEAT_BASE_ID = CHURCH_SEAT_BASE_ID + CHURCH_SEATS.length;
  const OUTDOOR_PARK_SEATS: SeatInstance[] = [
    // 西南荷花湖北岸观景长椅
    { id: OUTDOOR_PARK_SEAT_BASE_ID, x: 3410, y: 4426, facing: DIRECTION.Down, kind: 'bench', desk: -1 },
    // 北花园步道休息长椅
    { id: OUTDOOR_PARK_SEAT_BASE_ID + 1, x: 3960, y: 3630, facing: DIRECTION.Down, kind: 'bench', desk: -1 },
  ];

  /**
   * 广场双人长椅的右坐点：严格追加在全部既有座位之后，1..N 座位 id 零漂移。
   * 与左坐点（`SEAT_DRAFTS` 里的两条）同 `group`，两者共享一张长椅家具。
   */
  const PLAZA_BENCH_PARTNER_BASE_ID = OUTDOOR_PARK_SEAT_BASE_ID + OUTDOOR_PARK_SEATS.length;
  const PLAZA_BENCH_PARTNER_SEATS: SeatInstance[] = PLAZA_BENCHES.map((bench, index) => ({
    id: PLAZA_BENCH_PARTNER_BASE_ID + index,
    x: bench.x + PLAZA_BENCH_SEAT_DX,
    y: bench.seatY,
    facing: DIRECTION.Down,
    kind: 'bench' as const,
    desk: -1,
    group: bench.group,
  }));

  /** 广场双人长椅的坐点（家具按长椅画一次，座位循环必须跳过它们） */
  export function isPlazaBenchSeat(seat: SeatInstance): boolean {
    return seat.group !== undefined && seat.group.startsWith(PLAZA_BENCH_GROUP_PREFIX);
  }

  /** 夜店室内座位：追加在全表末尾，既有座位 id 零漂移 */
  const NIGHTCLUB_SEAT_BASE_ID = PLAZA_BENCH_PARTNER_BASE_ID + PLAZA_BENCH_PARTNER_SEATS.length;
  const NIGHTCLUB_SEATS: SeatInstance[] = [
    ...NIGHTCLUB_VIP_SOFAS.flatMap((sofa) =>
      sofa.seats.map((point) => ({
        x: point.x,
        y: point.y,
        facing: DIRECTION.Down,
        kind: 'couch' as const,
        desk: -1,
        group: sofa.group,
      })),
    ),
    ...NIGHTCLUB_BAR_STOOLS.map((point) => ({
      x: point.x,
      y: point.y,
      facing: DIRECTION.Down,
      kind: 'stool' as const,
      desk: -1,
    })),
    {
      x: NIGHTCLUB_DJ_SEAT.x,
      y: NIGHTCLUB_DJ_SEAT.y,
      facing: DIRECTION.Down,
      kind: 'stool' as const,
      desk: -1,
    },
  ].map((seat, index) => ({ id: NIGHTCLUB_SEAT_BASE_ID + index, ...seat }));

  /** 夜店座位由 `NightclubView` 绘制专属赛博卡座与发光高脚凳，`PropsView` 跳过 */
  export function isNightclubSeat(seatId: number): boolean {
    return seatId >= NIGHTCLUB_SEAT_BASE_ID && seatId < NIGHTCLUB_SEAT_BASE_ID + NIGHTCLUB_SEATS.length;
  }

  /** 教堂长椅由 `ChurchView` 精细绘制，`PropsView` 跳过，避免重复盖一张公园长椅 */
  export function isChurchPewSeat(seatId: number): boolean {
    return seatId >= CHURCH_SEAT_BASE_ID && seatId < CHURCH_SEAT_BASE_ID + CHURCH_SEATS.length;
  }

  export function isOutdoorParkBenchSeat(seatId: number): boolean {
    return (
      seatId >= OUTDOOR_PARK_SEAT_BASE_ID &&
      seatId < OUTDOOR_PARK_SEAT_BASE_ID + OUTDOOR_PARK_SEATS.length
    );
  }

  export function isClinicBedSeat(seatId: number): boolean {
    return CLINIC_BED_SEAT_IDS.includes(seatId);
  }

  export function isClinicConsultSeat(seatId: number): boolean {
    return seatId === CLINIC_CONSULT_SEAT_ID;
  }

  const SEATS: SeatInstance[] = [
    ...SEAT_DRAFTS.map((seat, index) => ({ id: index + 1, ...seat })),
    ...BENCH_SEATS,
    ...CLINIC_SEATS,
    ...OFFICE_LOUNGE_SEATS.map((seat, index) => ({
      id: SEAT_DRAFTS.length + BENCH_SEATS.length + CLINIC_SEATS.length + index + 1,
      desk: -1,
      ...seat,
    })),
    ...JAIL_SEATS.map((seat, index) => ({
      id:
        SEAT_DRAFTS.length +
        BENCH_SEATS.length +
        CLINIC_SEATS.length +
        OFFICE_LOUNGE_SEATS.length +
        index +
        1,
      desk: -1,
      ...seat,
    })),
    ...CLINIC_CHAIR_SEATS,
    ...APPENDED_SEATS,
    ...CHURCH_SEATS,
    ...OUTDOOR_PARK_SEATS,
    ...PLAZA_BENCH_PARTNER_SEATS,
    ...NIGHTCLUB_SEATS,
  ];

  /** 种树留白规则：排除建筑外框、门口铺装、主广场、道路与家具 */
  function isPlantable(x: number, y: number): boolean {
    if (!isOnLand(x, y, ISLAND_SAND + 38)) return false;
    // 水面与岸边 42px 内不种树：荷叶塘要有自己的空岸
    // 注意 `distanceSqToPolygon` 返回的是到边界的距离，内部不会返回 0，必须先判内点
    if (isWaterAt(x, y)) return false;
    for (const lake of LAKES) {
      if (distanceSqToPolygon(x, y, lake.points) < 42 * 42) return false;
    }
    const plazaDx = x - PLAZA_CENTER.x;
    const plazaDy = y - PLAZA_CENTER.y;
    if (plazaDx * plazaDx + plazaDy * plazaDy < (PLAZA_RADIUS + 60) * (PLAZA_RADIUS + 60)) return false;
    // 广场南北出口与南拱门通道留白：树不能长到正门中轴线上把出入口堵死
    if (Math.abs(plazaDx) < 64 && Math.abs(plazaDy) < 480) return false;
    for (const building of EXTERIOR_BUILDING_LIST) {
      if (rectContains(rectExpanded(building.rect, 56), x, y)) return false;
      // 门口 180px 净空在共享布局阶段直接拦截：避免产生「服务端有树碰撞、客户端跳过绘制」的隐形树
      const ddx = x - (building.doorTrigger.x + building.doorTrigger.w / 2);
      const ddy = y - (building.doorTrigger.y + building.doorTrigger.h);
      if (ddx * ddx + ddy * ddy < 180 * 180) return false;
    }
    if (rectContains(rectExpanded(CLINIC_EXTERIOR_RECT, 60), x, y)) return false;
    if (rectContains(rectExpanded(CLINIC_ACCESS_PAVING, 40), x, y)) return false;
    if (rectContains(rectExpanded(NIGHTCLUB_ACCESS_PAVING, 40), x, y)) return false;
    for (const paving of [COMPANY_FORECOURT, HOSPITAL_FORECOURT, PRISON_FORECOURT]) {
      if (rectContains(rectExpanded(paving, 30), x, y)) return false;
    }
    for (const paving of DOOR_PAVING) if (rectContains(rectExpanded(paving, 40), x, y)) return false;
    for (const bench of OUTDOOR_PARK_SEATS) {
      if (Math.abs(x - bench.x) < 46 && Math.abs(y - bench.y) < 46) return false;
    }
    for (const path of PATHS) {
      if (pointInPolygon(x, y, path.polygon)) return false;
      if (distanceSqToPolygon(x, y, path.polygon) < 55 * 55) return false;
    }
    for (const planter of PLANTERS) {
      const dx = planter.x - x;
      const dy = planter.y - y;
      if (dx * dx + dy * dy < (PLANTER_RADIUS + 30) * (PLANTER_RADIUS + 30)) return false;
    }
    for (const prop of PROPS) {
      if (Math.abs(prop.x - x) < 32 && Math.abs(prop.y - y) < 32) return false;
    }
    return true;
  }

  function isHeroPlantable(x: number, y: number): boolean {
    if (!isPlantable(x, y)) return false;
    return isOnLand(x, y, ISLAND_SAND + 52);
  }

  const BOTANICAL = buildBotanicalLayout({
    island: ISLAND,
    paths: PATHS,
    lakes: LAKES,
    isPlantable,
    isHeroPlantable,
  });

  const GROVES: TreeCluster[] = BOTANICAL.groves;
  const ALL_LOOSE_TREES: TreeInstance[] = BOTANICAL.looseTrees;

  export const AVENUE_TREE_COUNT = BOTANICAL.avenueTreeCount;
  export const HERO_TREE_COUNT = BOTANICAL.heroTreeCount;

  const PROP_SOLIDS: SolidRect[] = propSolids(PROPS);

  export const WORLD_LAYOUT: WorldLayout = {
    plaza: PLAZA,
    plazaRadius: PLAZA_RADIUS,
    office: CAMPUS_RECT,
    paths: PATHS,
    lakes: LAKES,
    groves: GROVES,
    looseTrees: ALL_LOOSE_TREES,
    flowerFields: [...FLOWER_FIELDS],
    planters: PLANTERS,
    island: ISLAND,
    regions: REGIONS,
    districts: DISTRICTS,
    desks: DESKS,
    seats: SEATS,
    props: PROPS,
    solids: [
      // 广场摆件的碰撞：坐标与 `public/ai/plaza/parts/instances.json` 一一对应
      ...PLAZA_PART_SOLIDS,
      ...DESK_SOLIDS,
      ...PROP_SOLIDS,
      ...HUB_SOLIDS,
      ...CAMPUS_SOLIDS,
      ...CLINIC_SOLIDS,
      ...CLINIC_FENCE_SOLIDS,
      ...CHURCH_SOLIDS,
      ...NIGHTCLUB_SOLIDS,
    ],
    buildings: [...CAMPUS_BUILDINGS],
    paved: [
      COMPANY_FORECOURT,
      HOSPITAL_FORECOURT,
      PRISON_FORECOURT,
      CLINIC_ACCESS_PAVING,
      CHURCH_ACCESS_PAVING,
      NIGHTCLUB_ACCESS_PAVING,
      ...DOOR_PAVING,
    ],
  };

  /**
   * 阻断隔空入座的硬障碍表（墙体 / 桌面 / 固定台面 / 大型吧台）：
   * 构造期静态收集一次，供 `canReachSeat` 零分配查询。
   */
  const SEAT_BLOCKING_SOLIDS: ReadonlyArray<WorldRect> = [
    ...WORLD_LAYOUT.solids.filter(
      (solid) => solid.kind === 'wall' || solid.kind === 'desk' || solid.kind === 'fixture',
    ),
    OFFICE_RECEPTION,
    OFFICE_PANTRY_BAR,
    OFFICE_TEA_TABLE,
    CLINIC_WARD.doctorDesk,
    CINEMA_BOX_OFFICE,
    CINEMA_CONCESSION,
    JAIL_WARDEN_DESK,
    NIGHTCLUB_DJ_BOOTH,
    NIGHTCLUB_BAR_COUNTER,
    ...JAIL_CELL_BAR_SOLIDS,
  ];

  /** 玩家所在区域名：室内优先命中，室外回落广场/大区/野地（256px RectGrid 零遍历） */
  const REGION_GRID = new RectGrid(REGIONS, (r) => r.rect, 256);

  const REGION_QUERY = {
    x: 0,
    y: 0,
    hit: '',
  };

  function visitRegion(region: RegionSpec, _index: number): boolean | void {
    if (!rectContains(region.rect, REGION_QUERY.x, REGION_QUERY.y)) return;
    REGION_QUERY.hit = region.name;
    return true;
  }

  export function regionAt(x: number, y: number): string {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return FALLBACK_REGION;
    const venue = venueAt(x, y);
    if (venue) return venue.name;
    if (isOnPlaza(x, y)) return PLAZA_REGION_NAME;
    REGION_QUERY.x = x;
    REGION_QUERY.y = y;
    REGION_QUERY.hit = '';
    REGION_GRID.queryPoint(x, y, visitRegion);
    return REGION_QUERY.hit || FALLBACK_REGION;
  }

  const SEAT_GRID = new PointGrid(SEATS, (s) => s, 128);

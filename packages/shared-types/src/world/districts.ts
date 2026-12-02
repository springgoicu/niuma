/**
 * 两区 + 场所注册表：分区、室内外身份、区域名、导览分组与小地图配色的唯一真相。
 *
 * 室内场景化改造后：
 * - 主地图只保留中央广场与两区街道、广场绿地与 4 栋独立像素房子（企业大楼 / 电影院 / 医院 / 监狱）；
 * - 走进任意房子大门即切换至对应的独立室内场景（`INDOOR_SCENES`）；
 * - `NAV_TARGETS` 导览终点指向主地图建筑门前传送区，自动寻路到达门口即可直接推门进入。
 */

import { JAIL, MEETING_ROOM, WORKROOM } from './campus';
import { CHURCH_RECT } from './church';
import { CLINIC_RECT } from './clinic';
import { NIGHTCLUB_RECT } from './nightclub';
import { rectContains, type WorldRect } from './geometry';
import { EXTERIOR_BUILDINGS, INDOOR_SCENES } from './interiors';

export const PLAZA_REGION_NAME = '中央迎宾广场';

export type DistrictId = 'corporate' | 'service';

export type SceneKind = 'indoor' | 'outdoor' | 'semi';

export interface DistrictSpec {
  readonly id: DistrictId;
  readonly name: string;
  readonly scene: SceneKind;
  readonly rects: ReadonlyArray<WorldRect>;
  readonly gate: { readonly x: number; readonly y: number };
  readonly color: number;
}

export const DISTRICTS: ReadonlyArray<DistrictSpec> = [
  {
    id: 'corporate',
    name: '企业区',
    scene: 'outdoor',
    rects: [{ x: 2560, y: 3020, w: 1360, h: 1180 }],
    gate: { x: 3560, y: 3676 },
    color: 0xc9b38a,
  },
  {
    id: 'service',
    name: '服务区',
    scene: 'outdoor',
    rects: [{ x: 4520, y: 3200, w: 1040, h: 1440 }],
    gate: { x: 4660, y: 4082 },
    color: 0xa8c4cc,
  },
];

export function districtById(id: DistrictId): DistrictSpec {
  const found = DISTRICTS.find((district) => district.id === id);
  if (!found) throw new Error(`DISTRICTS 缺少分区 ${id}`);
  return found;
}

export function districtAt(x: number, y: number): DistrictSpec | undefined {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
  for (const spec of DISTRICTS) {
    for (const rect of spec.rects) {
      if (rectContains(rect, x, y)) return spec;
    }
  }
  return undefined;
}

export type NavTargetId = 'workroom' | 'meeting' | 'theater' | 'clinic' | 'church' | 'prison' | 'nightclub';

export const PLAZA_HOME = { id: 'plaza', name: PLAZA_REGION_NAME } as const;

export interface VenueSpec {
  readonly id: string;
  readonly name: string;
  readonly district: DistrictId;
  readonly scene: SceneKind;
  readonly rect: WorldRect;
  readonly navId?: NavTargetId;
}

function venue(
  id: string,
  name: string,
  district: DistrictId,
  scene: SceneKind,
  rect: WorldRect,
  navId?: NavTargetId,
): VenueSpec {
  return { id, name, district, scene, rect, navId };
}

/**
 * 场所表（顺序即 `regionAt` 命中优先级）：先命中细分室内房间，再命中室内大楼整框。
 */
export const VENUES: ReadonlyArray<VenueSpec> = [
  // ---- 医院室内 ----
  venue('clinic', '医院', 'service', 'indoor', CLINIC_RECT, 'clinic'),
  // ---- 监狱室内 ----
  venue('jail', '监狱', 'service', 'indoor', JAIL, 'prison'),
  // ---- 企业大楼室内 ----
  venue('meeting', '会议室', 'corporate', 'indoor', MEETING_ROOM, 'meeting'),
  venue('workroom', '工作区', 'corporate', 'indoor', WORKROOM, 'workroom'),
  venue('office', '企业大楼', 'corporate', 'indoor', INDOOR_SCENES.office.rect),
  // ---- 电影院室内 ----
  venue('theater', '电影院', 'corporate', 'indoor', INDOOR_SCENES.cinema.rect, 'theater'),
  // ---- 教堂室内 ----
  venue('church', '教堂', 'corporate', 'indoor', CHURCH_RECT, 'church'),
  // ---- 夜店室内 ----
  venue('nightclub', '夜店', 'service', 'indoor', NIGHTCLUB_RECT, 'nightclub'),
];

export function venueAt(x: number, y: number): VenueSpec | undefined {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
  for (const spec of VENUES) {
    if (rectContains(spec.rect, x, y)) return spec;
  }
  return undefined;
}

export interface NavTarget {
  readonly id: NavTargetId;
  readonly name: string;
  readonly district: DistrictId;
  readonly scene: SceneKind;
  /** 主地图建筑参考中心：方位、距离与步行秒数均按主地图房子位置计算 */
  readonly x: number;
  readonly y: number;
  /** 主地图门前到达点（自动寻路走到这里直接进门，或站立可互动） */
  readonly arrive: { readonly x: number; readonly y: number };
}

function rectCenter(rect: WorldRect): { x: number; y: number } {
  return { x: rect.x + rect.w / 2, y: rect.y + rect.h / 2 };
}

export const NAV_ARRIVALS: Record<NavTargetId, { readonly x: number; readonly y: number }> = {
  workroom: {
    x: EXTERIOR_BUILDINGS.office.exitPoint.x,
    y: EXTERIOR_BUILDINGS.office.exitPoint.y,
  },
  meeting: {
    x: EXTERIOR_BUILDINGS.office.exitPoint.x,
    y: EXTERIOR_BUILDINGS.office.exitPoint.y,
  },
  theater: {
    x: EXTERIOR_BUILDINGS.cinema.exitPoint.x,
    y: EXTERIOR_BUILDINGS.cinema.exitPoint.y,
  },
  clinic: {
    x: EXTERIOR_BUILDINGS.hospital.exitPoint.x,
    y: EXTERIOR_BUILDINGS.hospital.exitPoint.y,
  },
  church: {
    x: EXTERIOR_BUILDINGS.church.exitPoint.x,
    y: EXTERIOR_BUILDINGS.church.exitPoint.y,
  },
  prison: {
    x: EXTERIOR_BUILDINGS.prison.exitPoint.x,
    y: EXTERIOR_BUILDINGS.prison.exitPoint.y,
  },
  nightclub: {
    x: EXTERIOR_BUILDINGS.nightclub.exitPoint.x,
    y: EXTERIOR_BUILDINGS.nightclub.exitPoint.y,
  },
};

const NAV_SOURCES: ReadonlyArray<{
  id: NavTargetId;
  name: string;
  district: DistrictId;
  scene: SceneKind;
  x: number;
  y: number;
}> = [
  { id: 'workroom', name: '工作区', district: 'corporate', scene: 'indoor', ...rectCenter(EXTERIOR_BUILDINGS.office.rect) },
  { id: 'meeting', name: '会议室', district: 'corporate', scene: 'indoor', ...rectCenter(EXTERIOR_BUILDINGS.office.rect) },
  { id: 'theater', name: '电影院', district: 'corporate', scene: 'indoor', ...rectCenter(EXTERIOR_BUILDINGS.cinema.rect) },
  { id: 'clinic', name: '医院', district: 'service', scene: 'indoor', ...rectCenter(EXTERIOR_BUILDINGS.hospital.rect) },
  { id: 'church', name: '教堂', district: 'corporate', scene: 'indoor', ...rectCenter(EXTERIOR_BUILDINGS.church.rect) },
  { id: 'prison', name: '监狱', district: 'service', scene: 'indoor', ...rectCenter(EXTERIOR_BUILDINGS.prison.rect) },
  { id: 'nightclub', name: '夜店', district: 'service', scene: 'indoor', ...rectCenter(EXTERIOR_BUILDINGS.nightclub.rect) },
];

export const NAV_TARGETS: readonly NavTarget[] = NAV_SOURCES.map(
  ({ id, name, district, scene, x, y }) => ({ id, name, district, scene, x, y, arrive: NAV_ARRIVALS[id] }),
);

export function navName(id: NavTargetId): string {
  const target = NAV_TARGETS.find((item) => item.id === id);
  if (!target) throw new Error(`NAV_TARGETS 缺少场所 ${id}`);
  return target.name;
}

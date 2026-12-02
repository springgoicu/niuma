import { describe, expect, it } from 'vitest';
import { PLAYER_RADIUS, isBlocked, resolveMotion } from '../world/collision';
import { EXTERIOR_BUILDINGS, INDOOR_SCENES } from '../world/interiors';
import {
  CLINIC_ACCESS_PAVING,
  CLINIC_AMBULANCE_SPOTS,
  CLINIC_BEDS,
  CLINIC_COUNTER,
  CLINIC_DROP,
  CLINIC_EXTERIOR_DROP,
  CLINIC_EXTERIOR_RECT,
  CLINIC_FENCE_SOLIDS,
  CLINIC_NURSE_ROAM_SPOTS,
  CLINIC_NURSE_SPOTS,
  CLINIC_RECT,
  CLINIC_RESPAWN_POINT,
  CLINIC_VEHICLE_ENTRY,
  CLINIC_WARD,
  clinicBedSide,
} from '../world/layout';

/** 服务广场上的空地：救护车从站外车位开出来后停在这里 */
const SQUARE_EXIT = { x: CLINIC_EXTERIOR_RECT.x + 68, y: CLINIC_EXTERIOR_RECT.y + CLINIC_EXTERIOR_RECT.h + 180 };

function overlaps(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** 沿直线每 2px 采一次样 */
function clearLine(from: { x: number; y: number }, to: { x: number; y: number }): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 2));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    if (isBlocked(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, PLAYER_RADIUS)) {
      return false;
    }
  }
  return true;
}

describe('新版 3 床大急诊大厅（医院室内口袋）', () => {
  it('主地图医院南侧正门广场与门垫几何畅通', () => {
    const door = EXTERIOR_BUILDINGS.hospital.doorTrigger;
    const exit = EXTERIOR_BUILDINGS.hospital.exitPoint;
    expect(isBlocked(exit.x, exit.y, PLAYER_RADIUS)).toBe(false);
    expect(isBlocked(door.x + door.w / 2, door.y + door.h / 2, PLAYER_RADIUS)).toBe(false);
    expect(isBlocked(CLINIC_ACCESS_PAVING.x + CLINIC_ACCESS_PAVING.w / 2, CLINIC_ACCESS_PAVING.y + 24, PLAYER_RADIUS)).toBe(false);
  });

  it('室内医院房间位于独立口袋中，外立面占地不可穿透', () => {
    expect(CLINIC_RECT).toEqual(INDOOR_SCENES.hospital.rect);
    expect(isBlocked(CLINIC_EXTERIOR_RECT.x + CLINIC_EXTERIOR_RECT.w / 2, CLINIC_EXTERIOR_RECT.y + CLINIC_EXTERIOR_RECT.h / 2)).toBe(true);
  });

  it('柜台后方保留宽敞护士工作带，3 张病床护工站位全部无阻挡', () => {
    expect(CLINIC_COUNTER.y - CLINIC_RECT.y).toBeGreaterThanOrEqual(38);
    for (const spot of CLINIC_NURSE_SPOTS) {
      expect(isBlocked(spot.x, spot.y, PLAYER_RADIUS)).toBe(false);
    }
    expect(CLINIC_BEDS).toHaveLength(3);
    for (let i = 0; i < CLINIC_BEDS.length; i += 1) {
      const side = clinicBedSide(i);
      expect(isBlocked(side.x, side.y, PLAYER_RADIUS), `bed ${i} side`).toBe(false);
    }
    expect(isBlocked(CLINIC_RESPAWN_POINT.x, CLINIC_RESPAWN_POINT.y, PLAYER_RADIUS)).toBe(false);
  });

  it('医院室内四面围墙挡人', () => {
    expect(isBlocked(CLINIC_RECT.x + 120, CLINIC_RECT.y + 4)).toBe(true);
    expect(isBlocked(CLINIC_RECT.x + 120, CLINIC_RECT.y + CLINIC_RECT.h - 4)).toBe(true);
    expect(isBlocked(CLINIC_RECT.x + 4, CLINIC_RECT.y + 80)).toBe(true);
    expect(isBlocked(CLINIC_RECT.x + CLINIC_RECT.w - 4, CLINIC_RECT.y + 80)).toBe(true);
    expect(resolveMotion(CLINIC_RECT.x + 120, CLINIC_RECT.y + 40, CLINIC_RECT.x + 120, CLINIC_RECT.y - 20).y).toBeGreaterThanOrEqual(CLINIC_RECT.y + 10);
  });

  it('护士巡走锚点全部在室内、可站立且覆盖候诊区与东侧开放区', () => {
    expect(CLINIC_NURSE_ROAM_SPOTS.length).toBeGreaterThanOrEqual(12);
    let south = 0;
    let east = 0;
    let north = 0;
    for (const spot of CLINIC_NURSE_ROAM_SPOTS) {
      // 不压墙：锚点必须落在可走矩形内部，且本身不与任何实心体重叠
      expect(spot.x).toBeGreaterThan(CLINIC_RECT.x + PLAYER_RADIUS);
      expect(spot.x).toBeLessThan(CLINIC_RECT.x + CLINIC_RECT.w - PLAYER_RADIUS);
      expect(spot.y).toBeGreaterThan(CLINIC_RECT.y + PLAYER_RADIUS);
      expect(spot.y).toBeLessThan(CLINIC_RECT.y + CLINIC_RECT.h - PLAYER_RADIUS);
      expect(isBlocked(spot.x, spot.y, PLAYER_RADIUS)).toBe(false);
      if (spot.y >= CLINIC_RECT.y + 300) south += 1;
      if (spot.x > CLINIC_RECT.x + 400) east += 1;
      if (spot.y < CLINIC_RECT.y + 80) north += 1;
    }
    // 三个方位都要有落点：护士不能只在柜台后那条工作带里打转
    expect(south).toBeGreaterThanOrEqual(4);
    expect(east).toBeGreaterThanOrEqual(2);
    expect(north).toBeGreaterThanOrEqual(2);
  });

  it('主地图南侧救护车通道敞开：双车位与室外落客点都能直插主路', () => {
    for (const spot of CLINIC_AMBULANCE_SPOTS) {
      expect(clearLine(spot, SQUARE_EXIT)).toBe(true);
    }
    expect(isBlocked(CLINIC_VEHICLE_ENTRY.x, CLINIC_VEHICLE_ENTRY.y, PLAYER_RADIUS)).toBe(false);
    expect(clearLine(CLINIC_VEHICLE_ENTRY, CLINIC_EXTERIOR_DROP)).toBe(true);
  });

  it('室内围墙不压柜台、三张病床、室内落点或室外救护车位', () => {
    for (const bar of CLINIC_FENCE_SOLIDS) {
      expect(overlaps(bar, CLINIC_COUNTER)).toBe(false);
      for (const bed of CLINIC_BEDS) expect(overlaps(bar, bed)).toBe(false);
    }
    for (const point of [CLINIC_DROP, CLINIC_EXTERIOR_DROP, ...CLINIC_AMBULANCE_SPOTS]) {
      expect(isBlocked(point.x, point.y, PLAYER_RADIUS)).toBe(false);
    }
  });

  it('挂号机、身高血压仪、全科诊台前后及 X 光灯箱站位均畅通可站', () => {
    const standPoints = [
      { x: CLINIC_WARD.kiosk.x + 24, y: CLINIC_WARD.kiosk.y },
      { x: CLINIC_WARD.scale.x + 24, y: CLINIC_WARD.scale.y },
      { x: CLINIC_WARD.doctorDesk.x + CLINIC_WARD.doctorDesk.w / 2, y: CLINIC_WARD.doctorDesk.y + CLINIC_WARD.doctorDesk.h + 18 },
      CLINIC_WARD.doctorSeat,
      { x: CLINIC_WARD.xrayBox.x - 18, y: CLINIC_WARD.xrayBox.y + CLINIC_WARD.xrayBox.h / 2 },
    ];
    for (const p of standPoints) {
      expect(isBlocked(p.x, p.y, PLAYER_RADIUS)).toBe(false);
    }
  });
});

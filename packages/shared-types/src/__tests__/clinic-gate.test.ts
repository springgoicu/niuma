import { describe, expect, it } from 'vitest';
import { PLAYER_RADIUS, resolveMotionInto } from '../world/collision';
import { CLINIC_DROP, CLINIC_RECT } from '../world/clinic';
import { isInClinicInterior, resolveWalkInto } from '../world/clinic-gate';
import { EXTERIOR_BUILDINGS, INDOOR_SCENES, portalAt, sceneIdAt } from '../world/interiors';

describe('医院独立室内场景与门口传送（Coordinate-Pocket）', () => {
  it('主地图踩到医院南门垫会命中进门传送门并落入室内医院', () => {
    const trigger = EXTERIOR_BUILDINGS.hospital.doorTrigger;
    const portal = portalAt(trigger.x + trigger.w / 2, trigger.y + trigger.h / 2);
    expect(portal).toBeDefined();
    expect(portal!.sourceScene).toBe('overworld');
    expect(portal!.targetScene).toBe('hospital');
    expect(isInClinicInterior(portal!.toX, portal!.toY)).toBe(true);
    expect(sceneIdAt(portal!.toX, portal!.toY)).toBe('hospital');
  });

  it('室内南侧出口门垫会送回主地图医院门外安全空地', () => {
    const mat = INDOOR_SCENES.hospital.exitMat;
    const portal = portalAt(mat.x + mat.w / 2, mat.y + mat.h / 2);
    expect(portal).toBeDefined();
    expect(portal!.sourceScene).toBe('hospital');
    expect(portal!.targetScene).toBe('overworld');
    expect(isInClinicInterior(portal!.toX, portal!.toY)).toBe(false);
    expect(portalAt(portal!.toX, portal!.toY)).toBeUndefined();
  });

  it('围墙与柜台碰撞依然有效，室内角色无法穿墙走出口袋边界', () => {
    const out = { x: 0, y: 0 };
    resolveWalkInto(
      out,
      CLINIC_RECT.x + 120,
      CLINIC_RECT.y + 30,
      CLINIC_RECT.x + 120,
      CLINIC_RECT.y - 30,
      PLAYER_RADIUS,
    );
    expect(out.y).toBeGreaterThanOrEqual(CLINIC_RECT.y + 10);
    expect(isInClinicInterior(out.x, out.y)).toBe(true);
  });

  it('室内大厅内部移动不受无谓阻挡，可顺利抵达急诊落点', () => {
    const out = { x: 0, y: 0 };
    resolveMotionInto(out, CLINIC_DROP.x - 40, CLINIC_DROP.y + 20, CLINIC_DROP.x, CLINIC_DROP.y);
    expect(isInClinicInterior(out.x, out.y)).toBe(true);
    expect(out.x).toBeCloseTo(CLINIC_DROP.x, 5);
    expect(out.y).toBeCloseTo(CLINIC_DROP.y, 5);
  });
});

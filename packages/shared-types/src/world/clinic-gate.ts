/**
 * 医院步行通行求解：全开放进入医院室内（推门进入），内部可自由走动并领取免费孟婆咖啡。
 */

import { CLINIC_RECT } from './clinic';
import { PLAYER_RADIUS, resolveMotionInto, type MotionTarget } from './collision';

/** 是否站在医院室内大厅 */
export function isInClinicInterior(x: number, y: number): boolean {
  return (
    x > CLINIC_RECT.x &&
    x < CLINIC_RECT.x + CLINIC_RECT.w &&
    y > CLINIC_RECT.y &&
    y < CLINIC_RECT.y + CLINIC_RECT.h
  );
}

/** 步行位移求解：统一走地形与实心体碰撞求解 */
export function resolveWalkInto(
  out: MotionTarget,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  radius: number = PLAYER_RADIUS,
): boolean {
  resolveMotionInto(out, fromX, fromY, toX, toY, radius);
  return false;
}

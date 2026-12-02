import { describe, expect, it } from 'vitest';
import { VIEW_RADIUS } from '../constants';
import { isWalkableSurface, PLAYER_RADIUS } from '../world/collision';
import {
  EXTERIOR_BUILDING_LIST,
  INDOOR_SCENE_LIST,
  PORTALS,
  isInAnyInterior,
  portalAt,
  sceneIdAt,
} from '../world/interiors';
import { ISLAND, SPAWN_CENTER } from '../world/layout';

function rectDistance(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): number {
  const dx = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w));
  const dy = Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h));
  return Math.hypot(dx, dy);
}

describe('Coordinate-Pocket 独立室内场景与传送门', () => {
  it('所有室内口袋彼此之间以及与主岛的间距均严格大于 VIEW_RADIUS，天然隔离 AOI 同步', () => {
    for (let i = 0; i < INDOOR_SCENE_LIST.length; i += 1) {
      const a = INDOOR_SCENE_LIST[i]!;
      expect(rectDistance(a.bounds, ISLAND.bounds), `${a.id} 与主岛间距`).toBeGreaterThan(VIEW_RADIUS);
      for (let j = i + 1; j < INDOOR_SCENE_LIST.length; j += 1) {
        const b = INDOOR_SCENE_LIST[j]!;
        expect(rectDistance(a.bounds, b.bounds), `${a.id} 与 ${b.id} 间距`).toBeGreaterThan(VIEW_RADIUS);
      }
    }
  });

  it('sceneIdAt 与 isInAnyInterior 准确识别主地图与 4 个室内场景', () => {
    expect(sceneIdAt(SPAWN_CENTER.x, SPAWN_CENTER.y)).toBe('overworld');
    expect(isInAnyInterior(SPAWN_CENTER.x, SPAWN_CENTER.y)).toBe(false);
    expect(isWalkableSurface(SPAWN_CENTER.x, SPAWN_CENTER.y, PLAYER_RADIUS)).toBe(true);

    for (const scene of INDOOR_SCENE_LIST) {
      expect(sceneIdAt(scene.entryPoint.x, scene.entryPoint.y)).toBe(scene.id);
      expect(isInAnyInterior(scene.entryPoint.x, scene.entryPoint.y, PLAYER_RADIUS)).toBe(true);
      expect(isWalkableSurface(scene.entryPoint.x, scene.entryPoint.y, PLAYER_RADIUS)).toBe(true);
    }
  });

  it('8 个双向传送门落点全部安全可站且不会连续二次触发传送', () => {
    expect(PORTALS).toHaveLength(EXTERIOR_BUILDING_LIST.length * 2);
    for (const portal of PORTALS) {
      const cx = portal.fromRect.x + portal.fromRect.w / 2;
      const cy = portal.fromRect.y + portal.fromRect.h / 2;
      expect(portalAt(cx, cy)?.id).toBe(portal.id);
      expect(sceneIdAt(portal.toX, portal.toY)).toBe(portal.targetScene);
      expect(portalAt(portal.toX, portal.toY)).toBeUndefined();
      expect(isWalkableSurface(portal.toX, portal.toY, PLAYER_RADIUS)).toBe(true);
    }
  });
});

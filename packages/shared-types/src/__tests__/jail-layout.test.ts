import { describe, expect, it } from 'vitest';
import {
  HOME_THEATER,
  JAIL,
  JAIL_ANCHOR,
  JAIL_ANCHORS,
  JAIL_DOOR,
  JAIL_DOOR_PAVING,
  JAIL_GUARD_POSTS,
  JAIL_SEATS,
  JAIL_WARDEN_DESK,
} from '../world/campus';
import { PLAYER_RADIUS, isBlocked } from '../world/collision';
import { rectContains } from '../world/geometry';
import { EXTERIOR_BUILDINGS, INDOOR_SCENES, portalAt, sceneIdAt } from '../world/interiors';
import { WORLD_LAYOUT, findNearestSeat, regionAt } from '../world/layout';

/**
 * 监狱布局（原小黑屋，Coordinate-Pocket 室内场景）：
 * - 主地图侧在服务区广场南侧独立建楼，南向正门门垫传送进入 `INDOOR_SCENES.prison`；
 * - 室内侧为 520×400 三监室布局，南侧设有 EXIT 门垫回到主地图；
 * - 三个反省点分驻三间牢房，均在室内且可站立。
 */
describe('监狱布局（Coordinate-Pocket 室内场景）', () => {
  it('主地图监狱外建筑位于服务区，室内口袋在独立坐标区且与电影院分离', () => {
    expect(JAIL.w).toBe(520);
    expect(JAIL.h).toBe(400);
    expect(JAIL).toEqual(INDOOR_SCENES.prison.rect);
    expect(JAIL.y).not.toBe(HOME_THEATER.y);
    expect(regionAt(EXTERIOR_BUILDINGS.prison.exitPoint.x, EXTERIOR_BUILDINGS.prison.exitPoint.y)).toBe('服务区');
    expect(sceneIdAt(JAIL.x + JAIL.w / 2, JAIL.y + JAIL.h / 2)).toBe('prison');
  });

  it('室内监狱四面围墙封闭挡人，南侧出口门垫可传回主地图', () => {
    expect(JAIL_DOOR.side).toBe('south');
    expect(isBlocked(JAIL.x + 120, JAIL.y + 4)).toBe(true);
    expect(isBlocked(JAIL.x + 4, JAIL.y + 120)).toBe(true);
    const exitMat = INDOOR_SCENES.prison.exitMat;
    const portal = portalAt(exitMat.x + exitMat.w / 2, exitMat.y + exitMat.h / 2);
    expect(portal?.targetScene).toBe('overworld');
  });

  it('主地图监狱门前铺装接进服务广场，且不挡人', () => {
    expect(JAIL_DOOR_PAVING.y).toBe(EXTERIOR_BUILDINGS.prison.rect.y + EXTERIOR_BUILDINGS.prison.rect.h);
    const insideDoor = { x: JAIL_DOOR_PAVING.x + JAIL_DOOR_PAVING.w / 2, y: JAIL_DOOR_PAVING.y + 12 };
    expect(WORLD_LAYOUT.paved.some((strip) => rectContains(strip, insideDoor.x, insideDoor.y))).toBe(true);
    expect(isBlocked(insideDoor.x, insideDoor.y)).toBe(false);
  });

  it('保安值守岗位分列监狱门外两侧：可站立、不挡正门、彼此不叠人', () => {
    expect(JAIL_GUARD_POSTS).toHaveLength(2);
    const door = EXTERIOR_BUILDINGS.prison.exitPoint;
    for (const post of JAIL_GUARD_POSTS) {
      expect(isBlocked(post.x, post.y, PLAYER_RADIUS)).toBe(false);
      // 全部停在门前，不会跑到园区另一头
      expect(Math.hypot(post.x - door.x, post.y - door.y)).toBeLessThanOrEqual(90);
    }
    for (let i = 0; i < JAIL_GUARD_POSTS.length; i += 1) {
      for (let j = i + 1; j < JAIL_GUARD_POSTS.length; j += 1) {
        const a = JAIL_GUARD_POSTS[i]!;
        const b = JAIL_GUARD_POSTS[j]!;
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(28);
      }
    }
  });

  it('反省点三个牢房站位都在室内、间隔分明且可站立', () => {
    expect(JAIL_ANCHORS).toHaveLength(3);
    expect(JAIL_ANCHORS[1]).toEqual(JAIL_ANCHOR);
    expect(JAIL_ANCHORS[0]!.x).toBeLessThan(JAIL_ANCHOR.x);
    expect(JAIL_ANCHORS[2]!.x).toBeGreaterThan(JAIL_ANCHOR.x);
    for (const point of JAIL_ANCHORS) {
      expect(rectContains(JAIL, point.x, point.y)).toBe(true);
      expect(isBlocked(point.x, point.y)).toBe(false);
    }
  });

  it('三间牢房前铁栅栏挡人且门洞敞通，值班台与可坐木凳碰撞对齐', () => {
    // 每间牢房 64px 门洞敞开可进出
    for (const anchor of JAIL_ANCHORS) {
      expect(isBlocked(anchor.x, JAIL.y + 186, PLAYER_RADIUS)).toBe(false);
    }
    // 门洞两侧前铁栅栏实心挡人
    for (const barX of [JAIL.x + 30, JAIL.x + 145, JAIL.x + 205, JAIL.x + 315, JAIL.x + 372, JAIL.x + 485]) {
      expect(isBlocked(barX, JAIL.y + 186, PLAYER_RADIUS)).toBe(true);
    }
    // 值班登记台本体挡人，走廊正中畅通
    expect(isBlocked(JAIL_WARDEN_DESK.x + JAIL_WARDEN_DESK.w / 2, JAIL_WARDEN_DESK.y + JAIL_WARDEN_DESK.h / 2)).toBe(true);
    expect(isBlocked(JAIL.x + 260, JAIL.y + 275, PLAYER_RADIUS)).toBe(false);
    // 3 间牢房木凳均可就近入座
    expect(JAIL_SEATS).toHaveLength(3);
    const stools = WORLD_LAYOUT.seats.filter(
      (s) => s.kind === 'stool' && rectContains(JAIL, s.x, s.y),
    );
    expect(stools).toHaveLength(3);
    for (const stool of stools) {
      expect(isBlocked(stool.x, stool.y, PLAYER_RADIUS)).toBe(false);
      expect(findNearestSeat(stool.x, stool.y, () => true)?.id).toBe(stool.id);
    }
  });
});

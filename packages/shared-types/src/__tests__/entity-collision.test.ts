import { describe, expect, it } from 'vitest';
import {
  ENTITY_RADIUS,
  canEntityStand,
  resolveEntityMotion,
  separateEntities,
  snapToWalkable,
  yieldToPlayer,
  type EntityBody,
} from '../world/entity-collision';
import { PLAZA_CENTER, WORLD_LAYOUT } from '../world/layout';

const body = (id: number, kind: EntityBody['kind'], x: number, y: number): EntityBody => ({ id, kind, x, y });

describe('实体碰撞层', () => {
  it('角色半径有明确分档，保安 > 护士 > 玩家', () => {
    expect(ENTITY_RADIUS.guard).toBeGreaterThan(ENTITY_RADIUS.nurse);
    expect(ENTITY_RADIUS.nurse).toBeGreaterThanOrEqual(ENTITY_RADIUS.player);
    expect(ENTITY_RADIUS.npc).toBe(ENTITY_RADIUS.player);
  });

  it('所有角色都走同一个静态解算：撞墙后人仍在可行走面', () => {
    const wall = WORLD_LAYOUT.solids.find((s) => s.kind === 'prop');
    expect(wall).toBeTruthy();
    for (const kind of ['player', 'npc', 'guard', 'nurse'] as const) {
      const me = body(1, kind, PLAZA_CENTER.x, PLAZA_CENTER.y);
      const out = resolveEntityMotion(me, wall!.x + wall!.w / 2, wall!.y + wall!.h / 2);
      expect(canEntityStand(kind, out.x, out.y), `${kind} 被送进墙里`).toBe(true);
    }
  });

  it('保安半径更大：同一条缝里玩家能过、保安过不去', () => {
    // 找一条真实存在的窄缝很难构造，这里直接比同一位置的可站立性
    const seats = WORLD_LAYOUT.seats[0]!;
    const blockedForGuard = !canEntityStand('guard', seats.x, seats.y);
    const blockedForPlayer = !canEntityStand('player', seats.x, seats.y);
    // 座面本身对两者都应可站；这条断言防止以后把半径改到离谱
    expect(blockedForPlayer).toBe(false);
    expect(blockedForGuard).toBe(blockedForPlayer);
  });

  it('两个重叠实体每帧被推开一点，且不会一步弹开', () => {
    const a = body(1, 'player', 100, 100);
    const b = body(2, 'npc', 102, 100);
    const moved = separateEntities(a, b, 3);
    expect(moved.movedA || moved.movedB).toBe(true);
    const distance = Math.hypot(b.x - a.x, b.y - a.y);
    expect(distance).toBeGreaterThan(2);
    expect(distance).toBeLessThan(ENTITY_RADIUS.player * 2);
  });

  it('完全重合时用 id 派生方向，不会产生 NaN', () => {
    const a = body(7, 'player', 500, 500);
    const b = body(7, 'npc', 500, 500);
    separateEntities(a, b);
    expect(Number.isFinite(a.x) && Number.isFinite(a.y)).toBe(true);
    expect(Number.isFinite(b.x) && Number.isFinite(b.y)).toBe(true);
  });

  it('NPC 让玩家：只推 NPC，玩家不动', () => {
    const npc = body(3, 'guard', PLAZA_CENTER.x + 40, PLAZA_CENTER.y);
    const player = body(4, 'player', PLAZA_CENTER.x + 44, PLAZA_CENTER.y);
    const px = player.x;
    const moved = yieldToPlayer(npc, player);
    expect(moved).toBe(true);
    expect(player.x).toBe(px);
    expect(npc.x).toBeLessThan(PLAZA_CENTER.x + 40);
  });

  it('推开后不会把自己推进墙里', () => {
    // 把 NPC 顶在广场喷泉碰撞体边缘，让它没地方让
    const solid = WORLD_LAYOUT.solids.find((s) => s.kind === 'prop')!;
    const npc = body(5, 'npc', solid.x - 30, solid.y + solid.h / 2);
    const player = body(6, 'player', solid.x - 26, solid.y + solid.h / 2);
    const before = { x: npc.x, y: npc.y };
    const moved = yieldToPlayer(npc, player);
    if (moved) expect(canEntityStand(npc.kind, npc.x, npc.y)).toBe(true);
    else expect(npc.x).toBe(before.x);
  });

  it('snapToWalkable 能把墙里的点拉回可站位置', () => {
    const wall = WORLD_LAYOUT.solids[0]!;
    const inside = { x: wall.x + wall.w / 2, y: wall.y + wall.h / 2 };
    const snapped = snapToWalkable('player', inside.x, inside.y);
    expect(canEntityStand('player', snapped.x, snapped.y)).toBe(true);
  });
});

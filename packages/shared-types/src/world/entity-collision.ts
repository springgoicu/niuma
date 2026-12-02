import { PLAYER_RADIUS, isBlocked, resolveMotion } from './collision';

/**
 * 统一的实体碰撞层：玩家、NPC、保安、护士走同一套规则。
 *
 * 设计口径（`docs/collision-system.md`）：
 * - **静态层**（建筑、props、水面、岛缘）：任何实体都不能穿，按各自半径解算；
 * - **实体层**：互相“软分离”，不是硬墙——硬墙会让两个 NPC 卡在门口互相顶死；
 * - **权限**：服务端持有权威坐标；NPC 让玩家，玩家之间不互撞（避免网络抖动放大成推挤）。
 */
export type EntityKind = 'player' | 'npc' | 'guard' | 'nurse';

/**
 * 各角色的碰撞半径（世界像素）。
 *
 * 保安比常人大一圈（护具 + 肩宽），护士小一点（模型更瘦），
 * 差异只影响静态碰撞与分离距离，移动速度另算。改这里就等于改全体。
 */
export const ENTITY_RADIUS: Record<EntityKind, number> = {
  player: PLAYER_RADIUS,
  npc: PLAYER_RADIUS,
  guard: PLAYER_RADIUS + 2,
  nurse: PLAYER_RADIUS + 1,
};

export interface EntityBody {
  readonly id: number;
  readonly kind: EntityKind;
  x: number;
  y: number;
}

export interface MotionResult {
  x: number;
  y: number;
  /** 是否被静态层挡过（滑动后仍落在可行走面上时为 true） */
  clamped: boolean;
}

/** 单步位移解算：与本地玩家同一套 `resolveMotion`，只是半径按角色取 */
export function resolveEntityMotion(
  body: EntityBody,
  targetX: number,
  targetY: number,
): MotionResult {
  const radius = ENTITY_RADIUS[body.kind];
  const out = resolveMotion(body.x, body.y, targetX, targetY, radius);
  return { x: out.x, y: out.y, clamped: out.x !== targetX || out.y !== targetY };
}

/** 该角色能不能站在这里（出生、传送、被推挤后的兜底判定） */
export function canEntityStand(kind: EntityKind, x: number, y: number): boolean {
  return Number.isFinite(x) && Number.isFinite(y) && !isBlocked(x, y, ENTITY_RADIUS[kind]);
}

/**
 * 实体软分离：把重叠的两个身体沿连线推开，每帧最多推 `maxPush` 像素。
 *
 * 为什么要限幅：一次推太多会让服务端坐标瞬移，客户端插值看起来像“闪了一下”。
 * 每帧 2~4px 足够在 0.2 秒内解开一次重叠，同时肉眼无感。
 */
export function separateEntities(
  a: EntityBody,
  b: EntityBody,
  maxPush = 3,
): { movedA: boolean; movedB: boolean } {
  const minDistance = ENTITY_RADIUS[a.kind] + ENTITY_RADIUS[b.kind];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distanceSq = dx * dx + dy * dy;
  if (distanceSq >= minDistance * minDistance) return { movedA: false, movedB: false };

  let nx: number;
  let ny: number;
  let overlap: number;
  if (distanceSq < 0.0001) {
    // 完全重合：用 id 派生一个稳定方向，避免两帧之间来回抖
    const angle = ((a.id * 2654435761) % 360) * (Math.PI / 180);
    nx = Math.cos(angle);
    ny = Math.sin(angle);
    overlap = minDistance;
  } else {
    const distance = Math.sqrt(distanceSq);
    nx = dx / distance;
    ny = dy / distance;
    overlap = minDistance - distance;
  }

  // 各让一半，再按 maxPush 限幅
  const push = Math.min(overlap / 2, maxPush);
  const beforeA = { x: a.x, y: a.y };
  const beforeB = { x: b.x, y: b.y };
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  return { movedA: a.x !== beforeA.x || a.y !== beforeA.y, movedB: b.x !== beforeB.x || b.y !== beforeB.y };
}

/**
 * NPC 让玩家：只推 NPC，玩家坐标不动。
 *
 * 玩家的位置由客户端上报、服务端裁决，若被 NPC 反向推动，
 * 会在客户端形成“我没按方向键却被挪了”的诡异手感。
 */
export function yieldToPlayer(npc: EntityBody, player: EntityBody, maxPush = 3): boolean {
  const minDistance = ENTITY_RADIUS[npc.kind] + ENTITY_RADIUS[player.kind];
  const dx = npc.x - player.x;
  const dy = npc.y - player.y;
  const distanceSq = dx * dx + dy * dy;
  if (distanceSq >= minDistance * minDistance) return false;

  const distance = Math.sqrt(distanceSq) || 0.0001;
  const push = Math.min(minDistance - distance + 0.5, maxPush);
  const nx = distanceSq < 0.0001 ? 1 : dx / distance;
  const ny = distanceSq < 0.0001 ? 0 : dy / distance;
  const nextX = npc.x + nx * push;
  const nextY = npc.y + ny * push;
  // 让位后不能把自己让进墙里：站不住就保持原位，交给下一帧
  if (!canEntityStand(npc.kind, nextX, nextY)) return false;
  npc.x = nextX;
  npc.y = nextY;
  return true;
}

/** 把一个点夹回可行走面：出生点、传送落点、被推挤后的兜底 */
export function snapToWalkable(
  kind: EntityKind,
  x: number,
  y: number,
  step = 8,
): { x: number; y: number } {
  if (canEntityStand(kind, x, y)) return { x, y };
  const radius = ENTITY_RADIUS[kind];
  for (let ring = 1; ring <= 12; ring += 1) {
    const r = ring * step;
    for (let i = 0; i < 16; i += 1) {
      const angle = (i / 16) * Math.PI * 2;
      const nx = x + Math.cos(angle) * r;
      const ny = y + Math.sin(angle) * r;
      if (!isBlocked(nx, ny, radius)) return { x: nx, y: ny };
    }
  }
  return { x, y };
}

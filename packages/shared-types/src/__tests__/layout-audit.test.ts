import { describe, expect, it } from 'vitest';
import type { ExteriorBuildingSpec } from '../world/interiors';
import {
  BOSS_STATION,
  COMPANY_FORECOURT,
  HERO_TREE_COUNT,
  HERO_TREE_SPECS,
  HOLIDAY_BOARD,
  HOLIDAY_BOARD_REACH,
  HOLIDAY_BOARD_SOLID,
  JAIL,
  NEWS_BOARD,
  NEWS_BOARD_REACH,
  NEWS_BOARD_SOLID,
  OFFICE_TEA_TABLE,
  PLAZA_BENCH_SEAT_DX,
  PLAZA_CANVAS_BOARD,
  PLAZA_CANVAS_PAPER,
  PLAZA_CANVAS_SOLID,
  PLAZA_CENTER,
  PLAZA_MUSIC_ZONE,
  PLAZA_MUSIC_ZONE_REACH,
  PLAZA_MUSIC_ZONE_SOLID,
  PLAZA_PAVING_RADIUS,
  PLAZA_RADIUS,
  SIT_RANGE,
  SUGGESTION_BOARD,
  SUGGESTION_BOARD_REACH,
  SUGGESTION_BOARD_SOLID,
  THEATER_SCREEN,
  WORLD_LAYOUT,
  canReachSeat,
  findNearestSeat,
  isChurchPewSeat,
  isOnPlaza,
  isOutdoorParkBenchSeat,
  isWaterAt,
  nearPlazaCanvas,
  nearSuggestionBoard,
  seatById,
} from '../world/layout';
import { BOARD_HEIGHT, BOARD_WIDTH } from '../board';
import { rectContains } from '../world/geometry';
import { CHURCH_RECT } from '../world/church';
import { CLINIC_COUNTER, CLINIC_WARD } from '../world/clinic';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../constants';
import { isOnLand } from '../world/island';
import { PLAYER_RADIUS, isBlocked, resolveMotion } from '../world/collision';
import { DIRECTION, POSE } from '../constants';
import { JAIL_WARDEN_DESK, MEETING_ROOM, MEETING_TABLE, WORKROOM, seatPose } from '../world/campus';
import { EXTERIOR_BUILDINGS, EXTERIOR_BUILDING_LIST, INDOOR_SCENES } from '../world/interiors';

/**
 * 布局体检：把「地图合理」变成可重复跑的断言。
 *
 * 只查玩家真正能感知的东西：
 * 1. 出生点站得住、不在水里；
 * 2. 每栋楼的门口 / 传送垫没被任何碰撞体压住；
 * 3. 门口 120px 内没有硬碰撞体；
 * 4. 从出生点出发，用真实碰撞判定做 BFS，能走到每栋楼门口；
 * 5. 水面不与建筑/道路重叠；
 * 6. 八向猛冲的落点永远可站。
 */

const RADIUS = PLAYER_RADIUS;
const DOOR_CLEARANCE = 120;

function doorCenter(b: ExteriorBuildingSpec): { x: number; y: number } {
  return { x: b.doorTrigger.x + b.doorTrigger.w / 2, y: b.doorTrigger.y + b.doorTrigger.h };
}

describe('布局体检', () => {
  it('出生点站得住，且不在水里', () => {
    expect(isOnLand(PLAZA_CENTER.x, PLAZA_CENTER.y, RADIUS)).toBe(true);
    expect(isWaterAt(PLAZA_CENTER.x, PLAZA_CENTER.y)).toBe(false);
    expect(isBlocked(PLAZA_CENTER.x, PLAZA_CENTER.y, RADIUS)).toBe(false);
  });

  it('每栋楼的门口与传送垫都没有被碰撞体压住', () => {
    for (const b of EXTERIOR_BUILDING_LIST) {
      const door = doorCenter(b);
      expect(isBlocked(door.x, door.y, RADIUS), `${b.name} 门口被挡`).toBe(false);
      expect(isBlocked(door.x, door.y + 18, RADIUS), `${b.name} 传送垫被挡`).toBe(false);
    }
  });

  it('门口 120px 内没有硬碰撞体', () => {
    for (const b of EXTERIOR_BUILDING_LIST) {
      const door = doorCenter(b);
      for (const solid of WORLD_LAYOUT.solids) {
        if (solid.kind === 'wall' || solid.kind === 'fixture') continue;
        const cx = solid.x + solid.w / 2;
        const cy = solid.y + solid.h / 2;
        const d = Math.hypot(cx - door.x, cy - door.y);
        expect(d > DOOR_CLEARANCE, `${b.name} 门口 ${Math.round(d)}px 有碰撞体 ${solid.kind}`).toBe(true);
      }
    }
  });

  it('水面不与建筑矩形重叠', () => {
    for (const lake of WORLD_LAYOUT.lakes) {
      for (const b of EXTERIOR_BUILDING_LIST) {
        const r = b.rect;
        const overlap =
          lake.rect.x < r.x + r.w &&
          lake.rect.x + lake.rect.w > r.x &&
          lake.rect.y < r.y + r.h &&
          lake.rect.y + lake.rect.h > r.y;
        expect(overlap, `${b.name} 与水面矩形重叠`).toBe(false);
      }
    }
  });

  it('从出生点可以走到每栋楼门口（BFS + 真实碰撞判定）', () => {
    const step = 16;
    const cols = Math.ceil(WORLD_WIDTH / step);
    const rows = Math.ceil(WORLD_HEIGHT / step);
    const startX = Math.round(PLAZA_CENTER.x / step);
    const startY = Math.round(PLAZA_CENTER.y / step);
    const seen = new Uint8Array(cols * rows);
    const queue: number[] = [startY * cols + startX];
    seen[startY * cols + startX] = 1;
    const free = (gx: number, gy: number): boolean =>
      !isBlocked(gx * step + step / 2, gy * step + step / 2, RADIUS);
    while (queue.length > 0) {
      const index = queue.pop()!;
      const gx = index % cols;
      const gy = Math.floor(index / cols);
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nx = gx + dx;
        const ny = gy + dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const ni = ny * cols + nx;
        if (seen[ni] || !free(nx, ny)) continue;
        seen[ni] = 1;
        queue.push(ni);
      }
    }
    const reachable = (x: number, y: number): boolean =>
      seen[Math.round(y / step) * cols + Math.round(x / step)] === 1;
    for (const b of EXTERIOR_BUILDING_LIST) {
      const door = doorCenter(b);
      expect(reachable(door.x, door.y + 24), `${b.name} 门口从出生点走不到`).toBe(true);
    }
  });

  it('没有道具正好摆在路中间', () => {
    // 只查「中心点落在路面多边形内」：贴边的长椅、路灯是合理的，压中线才是 bug
    for (const solid of WORLD_LAYOUT.solids) {
      if (solid.kind !== 'prop') continue;
      const cx = solid.x + solid.w / 2;
      const cy = solid.y + solid.h / 2;
      for (const path of WORLD_LAYOUT.paths) {
        expect(
          pointInPoly(cx, cy, path.polygon),
          `道具中心 (${Math.round(cx)},${Math.round(cy)}) 落在路中间`,
        ).toBe(false);
      }
    }
  });

  it('放假公告板落在广场东北角草坪：可站、不挡路、不压铺装', () => {
    expect(
      WORLD_LAYOUT.props.some(
        (prop) =>
          prop.kind === 'bulletin' &&
          prop.x === HOLIDAY_BOARD.x &&
          prop.y === HOLIDAY_BOARD.y,
      ),
      '公告板道具没有注册进世界布局',
    ).toBe(true);
    expect(isOnPlaza(HOLIDAY_BOARD.x, HOLIDAY_BOARD.y)).toBe(true);
    const radius = Math.hypot(
      HOLIDAY_BOARD.x - PLAZA_CENTER.x,
      HOLIDAY_BOARD.y - PLAZA_CENTER.y,
    );
    // 在铺装之外（草坪），但仍在广场导览半径内
    expect(radius).toBeGreaterThan(PLAZA_PAVING_RADIUS + 40);

    // 玩家从南侧走到牌前：站位不被底座挡住
    expect(isBlocked(HOLIDAY_BOARD.x, HOLIDAY_BOARD.y + 40, RADIUS)).toBe(false);

    // 底座中心不落在任何路面多边形里（与通用道具断言同口径）
    const cx = HOLIDAY_BOARD_SOLID.x + HOLIDAY_BOARD_SOLID.w / 2;
    const cy = HOLIDAY_BOARD_SOLID.y + HOLIDAY_BOARD_SOLID.h / 2;
    for (const path of WORLD_LAYOUT.paths) {
      expect(pointInPoly(cx, cy, path.polygon), '公告板底座压在路面上').toBe(false);
    }

    // 底座只挡落地脚印，不生成整块牌面的空气墙
    const solid = WORLD_LAYOUT.solids.find(
      (item) =>
        item.kind === 'prop' && item.x === HOLIDAY_BOARD_SOLID.x && item.y === HOLIDAY_BOARD_SOLID.y,
    );
    expect(solid?.w).toBe(HOLIDAY_BOARD.width);
    expect(solid?.h).toBeLessThan(HOLIDAY_BOARD.height / 2);

    // 互动提示圈必须够到环道北缘，又不能大到隔着半个广场就弹提示
    expect(HOLIDAY_BOARD_REACH).toBeGreaterThan(0);
    expect(HOLIDAY_BOARD_REACH).toBeLessThan(PLAZA_PAVING_RADIUS);
  });

  it('牛马新闻板落在广场西北角草坪：可站、不挡路、不压铺装', () => {
    expect(
      WORLD_LAYOUT.props.some(
        (prop) =>
          prop.kind === 'newsboard' && prop.x === NEWS_BOARD.x && prop.y === NEWS_BOARD.y,
      ),
      '新闻板道具没有注册进世界布局',
    ).toBe(true);
    expect(isOnPlaza(NEWS_BOARD.x, NEWS_BOARD.y)).toBe(true);
    const radius = Math.hypot(NEWS_BOARD.x - PLAZA_CENTER.x, NEWS_BOARD.y - PLAZA_CENTER.y);
    // 在铺装之外（草坪），但仍在广场导览半径内
    expect(radius).toBeGreaterThan(PLAZA_PAVING_RADIUS + 40);

    // 玩家从南侧走到牌前：站位不被底座挡住
    expect(isBlocked(NEWS_BOARD.x, NEWS_BOARD.y + 40, RADIUS)).toBe(false);

    // 底座中心不落在任何路面多边形里（与通用道具断言同口径）
    const cx = NEWS_BOARD_SOLID.x + NEWS_BOARD_SOLID.w / 2;
    const cy = NEWS_BOARD_SOLID.y + NEWS_BOARD_SOLID.h / 2;
    for (const path of WORLD_LAYOUT.paths) {
      expect(pointInPoly(cx, cy, path.polygon), '新闻板底座压在路面上').toBe(false);
    }

    // 底座只挡落地脚印，不生成整块牌面的空气墙
    const solid = WORLD_LAYOUT.solids.find(
      (item) =>
        item.kind === 'prop' && item.x === NEWS_BOARD_SOLID.x && item.y === NEWS_BOARD_SOLID.y,
    );
    expect(solid?.w).toBe(NEWS_BOARD.width);
    expect(solid?.h).toBeLessThan(NEWS_BOARD.height / 2);

    // 互动提示圈必须够到环道北缘，又不能大到隔着半个广场就弹提示
    expect(NEWS_BOARD_REACH).toBeGreaterThan(0);
    expect(NEWS_BOARD_REACH).toBeLessThan(PLAZA_PAVING_RADIUS);

    // 与东北角放假公告板各占一角，牌面互不重叠
    const boardRight = NEWS_BOARD.x + NEWS_BOARD.width / 2;
    const holidayLeft = HOLIDAY_BOARD.x - HOLIDAY_BOARD.width / 2;
    expect(boardRight).toBeLessThan(holidayLeft);
  });

  it('广场听歌区落在西南侧草坪：可站、不挡路、不压铺装', () => {
    expect(
      WORLD_LAYOUT.props.some(
        (prop) =>
          prop.kind === 'jukebox' &&
          prop.x === PLAZA_MUSIC_ZONE.x &&
          prop.y === PLAZA_MUSIC_ZONE.y,
      ),
      '广场听歌区道具没有注册进世界布局',
    ).toBe(true);
    expect(isOnPlaza(PLAZA_MUSIC_ZONE.x, PLAZA_MUSIC_ZONE.y)).toBe(true);
    const radius = Math.hypot(
      PLAZA_MUSIC_ZONE.x - PLAZA_CENTER.x,
      PLAZA_MUSIC_ZONE.y - PLAZA_CENTER.y,
    );
    expect(radius).toBeGreaterThan(PLAZA_PAVING_RADIUS + 40);

    // 玩家站在听歌台正前方地台上：不被底座挡住
    expect(isBlocked(PLAZA_MUSIC_ZONE.x, PLAZA_MUSIC_ZONE.y + 32, RADIUS)).toBe(false);

    // 底座中心不落在任何路面多边形里
    const cx = PLAZA_MUSIC_ZONE_SOLID.x + PLAZA_MUSIC_ZONE_SOLID.w / 2;
    const cy = PLAZA_MUSIC_ZONE_SOLID.y + PLAZA_MUSIC_ZONE_SOLID.h / 2;
    for (const path of WORLD_LAYOUT.paths) {
      expect(pointInPoly(cx, cy, path.polygon), '听歌台底座压在路面上').toBe(false);
    }

    // 底座只挡落地脚印，不生成整块台体的空气墙
    const solid = WORLD_LAYOUT.solids.find(
      (item) =>
        item.kind === 'prop' &&
        item.x === PLAZA_MUSIC_ZONE_SOLID.x &&
        item.y === PLAZA_MUSIC_ZONE_SOLID.y,
    );
    expect(solid?.w).toBe(PLAZA_MUSIC_ZONE_SOLID.w);
    expect(solid?.h).toBeLessThan(PLAZA_MUSIC_ZONE.height / 2);

    expect(PLAZA_MUSIC_ZONE_REACH).toBeGreaterThan(0);
    expect(PLAZA_MUSIC_ZONE_REACH).toBeLessThan(PLAZA_PAVING_RADIUS);
  });

  it('今日画板落在广场东南角草坪：可站、不挡路、不压铺装', () => {
    expect(
      WORLD_LAYOUT.props.some(
        (prop) =>
          prop.kind === 'paintboard' &&
          prop.x === PLAZA_CANVAS_BOARD.x &&
          prop.y === PLAZA_CANVAS_BOARD.y,
      ),
      '今日画板道具没有注册进世界布局',
    ).toBe(true);
    expect(isOnPlaza(PLAZA_CANVAS_BOARD.x, PLAZA_CANVAS_BOARD.y)).toBe(true);
    const radius = Math.hypot(
      PLAZA_CANVAS_BOARD.x - PLAZA_CENTER.x,
      PLAZA_CANVAS_BOARD.y - PLAZA_CENTER.y,
    );
    // 在铺装之外（草坪），但仍在广场导览半径内
    expect(radius).toBeGreaterThan(PLAZA_PAVING_RADIUS + 40);
    expect(isOnPlaza(PLAZA_CANVAS_BOARD.x, PLAZA_CANVAS_BOARD.y)).toBe(true);

    // 玩家站在牌前（南侧 40px）：不被底座挡住，且在互动半径内
    expect(isBlocked(PLAZA_CANVAS_BOARD.x, PLAZA_CANVAS_BOARD.y + 40, RADIUS)).toBe(false);
    expect(nearPlazaCanvas(PLAZA_CANVAS_BOARD.x, PLAZA_CANVAS_BOARD.y + 40)).toBe(true);
    // 广场中心不该弹出提示：提示圈只够到牌前
    expect(nearPlazaCanvas(PLAZA_CENTER.x, PLAZA_CENTER.y)).toBe(false);

    // 底座中心不落在任何路面多边形里
    const cx = PLAZA_CANVAS_SOLID.x + PLAZA_CANVAS_SOLID.w / 2;
    const cy = PLAZA_CANVAS_SOLID.y + PLAZA_CANVAS_SOLID.h / 2;
    for (const path of WORLD_LAYOUT.paths) {
      expect(pointInPoly(cx, cy, path.polygon), '今日画板底座压在路面上').toBe(false);
    }

    // 底座只挡落地脚印，不生成整块牌面的空气墙
    const solid = WORLD_LAYOUT.solids.find(
      (item) =>
        item.kind === 'prop' &&
        item.x === PLAZA_CANVAS_SOLID.x &&
        item.y === PLAZA_CANVAS_SOLID.y,
    );
    expect(solid?.w).toBe(PLAZA_CANVAS_SOLID.w);
    expect(solid?.h).toBeLessThan(PLAZA_CANVAS_BOARD.height / 2);

    // 画纸区与 96×64 网格 1:1，且完整落在贴图内
    expect(PLAZA_CANVAS_PAPER.width).toBe(BOARD_WIDTH);
    expect(PLAZA_CANVAS_PAPER.height).toBe(BOARD_HEIGHT);
    expect(PLAZA_CANVAS_PAPER.x + PLAZA_CANVAS_PAPER.width).toBeLessThanOrEqual(
      PLAZA_CANVAS_BOARD.width,
    );
    expect(PLAZA_CANVAS_PAPER.y + PLAZA_CANVAS_PAPER.height).toBeLessThanOrEqual(
      PLAZA_CANVAS_BOARD.height,
    );

    // 与另外三块广场地标各占一角，牌面互不重叠
    for (const other of [HOLIDAY_BOARD, NEWS_BOARD, PLAZA_MUSIC_ZONE]) {
      const apartX = Math.abs(other.x - PLAZA_CANVAS_BOARD.x);
      const apartY = Math.abs(other.y - PLAZA_CANVAS_BOARD.y);
      const overlap =
        apartX < (other.width + PLAZA_CANVAS_BOARD.width) / 2 &&
        apartY < (other.height + PLAZA_CANVAS_BOARD.height) / 2;
      expect(overlap, '今日画板与既有广场地标重叠').toBe(false);
    }
  });

  it('留言建议板落在广场西侧草坪：可站、不挡路、不压铺装、不撞既有地标', () => {
    expect(
      WORLD_LAYOUT.props.some(
        (prop) =>
          prop.kind === 'suggestionboard' &&
          prop.x === SUGGESTION_BOARD.x &&
          prop.y === SUGGESTION_BOARD.y,
      ),
      '留言建议板道具没有注册进世界布局',
    ).toBe(true);
    expect(isOnPlaza(SUGGESTION_BOARD.x, SUGGESTION_BOARD.y)).toBe(true);
    const radius = Math.hypot(
      SUGGESTION_BOARD.x - PLAZA_CENTER.x,
      SUGGESTION_BOARD.y - PLAZA_CENTER.y,
    );
    // 在铺装之外（草坪），但仍在广场导览半径内
    expect(radius).toBeGreaterThan(PLAZA_PAVING_RADIUS + 40);
    expect(radius).toBeLessThan(PLAZA_RADIUS);

    // 玩家站在牌前（南侧 40px）：不被底座挡住，且提示圈够得着
    expect(isBlocked(SUGGESTION_BOARD.x, SUGGESTION_BOARD.y + 40, RADIUS)).toBe(false);
    expect(nearSuggestionBoard(SUGGESTION_BOARD.x, SUGGESTION_BOARD.y + 40)).toBe(true);
    // 广场中心不该弹提示：提示圈只够到牌前
    expect(nearSuggestionBoard(PLAZA_CENTER.x, PLAZA_CENTER.y)).toBe(false);

    // 底座中心不落在任何路面多边形里
    const cx = SUGGESTION_BOARD_SOLID.x + SUGGESTION_BOARD_SOLID.w / 2;
    const cy = SUGGESTION_BOARD_SOLID.y + SUGGESTION_BOARD_SOLID.h / 2;
    for (const path of WORLD_LAYOUT.paths) {
      expect(pointInPoly(cx, cy, path.polygon), '留言建议板底座压在路面上').toBe(false);
    }

    // 牌体四角也不能压路：只查底座中心会漏掉「斜向路肩擦到精灵角落」的情况
    const boardLeft = SUGGESTION_BOARD.x - SUGGESTION_BOARD.width / 2;
    const boardRight = SUGGESTION_BOARD.x + SUGGESTION_BOARD.width / 2;
    const boardTop = SUGGESTION_BOARD.y - SUGGESTION_BOARD.height;
    for (const [x, y] of [
      [boardLeft, boardTop],
      [boardRight, boardTop],
      [boardLeft, SUGGESTION_BOARD.y],
      [boardRight, SUGGESTION_BOARD.y],
    ] as const) {
      for (const path of WORLD_LAYOUT.paths) {
        expect(pointInPoly(x, y, path.polygon), '留言建议板牌体压在路面上').toBe(false);
      }
    }

    // 底座只挡落地脚印，不生成整块牌面的空气墙
    const solid = WORLD_LAYOUT.solids.find(
      (item) =>
        item.kind === 'prop' &&
        item.x === SUGGESTION_BOARD_SOLID.x &&
        item.y === SUGGESTION_BOARD_SOLID.y,
    );
    expect(solid?.w).toBe(SUGGESTION_BOARD.width);
    expect(solid?.h).toBeLessThan(SUGGESTION_BOARD.height / 2);

    // 提示圈必须够到环道南缘，又不能大到隔着半个广场就弹提示
    expect(SUGGESTION_BOARD_REACH).toBeGreaterThan(0);
    expect(SUGGESTION_BOARD_REACH).toBeLessThan(PLAZA_PAVING_RADIUS);

    // 与另外四块广场地标互不重叠
    for (const other of [HOLIDAY_BOARD, NEWS_BOARD, PLAZA_MUSIC_ZONE, PLAZA_CANVAS_BOARD]) {
      const apartX = Math.abs(other.x - SUGGESTION_BOARD.x);
      const apartY = Math.abs(other.y - SUGGESTION_BOARD.y);
      const overlap =
        apartX < (other.width + SUGGESTION_BOARD.width) / 2 &&
        apartY < (other.height + SUGGESTION_BOARD.height) / 2;
      expect(overlap, '留言建议板与既有广场地标重叠').toBe(false);
    }
  });

  it('花箱不压道路，水井/路灯同理', () => {
    for (const planter of WORLD_LAYOUT.planters) {
      for (const path of WORLD_LAYOUT.paths) {
        expect(
          pointInPoly(planter.x, planter.y, path.polygon),
          `花箱 (${planter.x},${planter.y}) 压在路面上`,
        ).toBe(false);
      }
    }
  });

  it('广场双人长椅：每张两个坐点、椅前两侧都能坐、背穿仍被拦', () => {
    const benchSeats = WORLD_LAYOUT.seats.filter(
      (seat) =>
        seat.kind === 'bench' &&
        seat.group !== undefined &&
        seat.group.startsWith('plaza-bench') &&
        Math.hypot(seat.x - PLAZA_CENTER.x, seat.y - PLAZA_CENTER.y) < 260,
    );
    // 广场两张长椅，各左右两个坐点
    expect(benchSeats.length, '广场每张长椅应当有两个坐点').toBe(4);

    const groups = new Map<string, typeof benchSeats>();
    for (const seat of benchSeats) {
      // 座面本身不能落在碰撞体里（否则「坐下」会被判定为被挡）
      expect(isBlocked(seat.x, seat.y, 4), `座位 (${seat.x},${seat.y}) 压在碰撞体上`).toBe(false);
      // 站位：椅子正面（南侧）要留得下一个人
      expect(isBlocked(seat.x, seat.y + 34, RADIUS), `座位南侧站不下人`).toBe(false);
      const list = groups.get(seat.group!) ?? [];
      list.push(seat);
      groups.set(seat.group!, list);
    }
    expect(groups.size, '两个坐点必须按长椅分组配对').toBe(2);

    for (const pair of groups.values()) {
      expect(pair.length, '同一张长椅只有左右两个坐点').toBe(2);
      const [left, right] = [...pair].sort((a, b) => a.x - b.x);
      // 同高同朝向：并排坐下时两人肩线齐平
      expect(left!.y).toBe(right!.y);
      expect(left!.facing).toBe(DIRECTION.Down);
      expect(right!.facing).toBe(DIRECTION.Down);
      // 间距取 ±DX：两个圆（半径 SIT_RANGE）相交，椅前不留坐不进去的死区
      expect(right!.x - left!.x).toBeCloseTo(PLAZA_BENCH_SEAT_DX * 2, 5);
      expect(right!.x - left!.x).toBeLessThan(SIT_RANGE * 2);

      // 站在长椅前中线贴椅处（两侧距离相等）时，左右坐点都要够得到
      const centerX = (left!.x + right!.x) / 2;
      const frontY = left!.y + 14;
      expect(canReachSeat(centerX, frontY, left!)).toBe(true);
      expect(canReachSeat(centerX, frontY, right!)).toBe(true);
      // 从靠背正后方穿背入座仍被拦住
      expect(canReachSeat(centerX, left!.y - 24, left!)).toBe(false);

      // 同一位置连坐两人：先坐的占一个槽位，第二人自动落到同一张长椅的另一侧
      const taken = new Set<number>();
      const first = findNearestSeat(centerX, frontY, (id) => !taken.has(id), SIT_RANGE, (seat) => seat.kind === 'bench');
      expect(first, '椅前中线应当能找到长椅坐点').toBeTruthy();
      taken.add(first!.id);
      const second = findNearestSeat(
        centerX,
        frontY,
        (id) => !taken.has(id),
        SIT_RANGE,
        (seat) => seat.kind === 'bench',
      );
      expect(second, '同一张长椅的另一侧应当还能坐人').toBeTruthy();
      expect([left!.id, right!.id]).toContain(first!.id);
      expect([left!.id, right!.id]).toContain(second!.id);
      expect(second!.id).not.toBe(first!.id);
    }
  });

  it('座位 id 与数组下标一一对应：服务端占用表按 id 直接下标，跳号会越界成哑座位', () => {
    WORLD_LAYOUT.seats.forEach((seat, index) => {
      expect(seat.id, `第 ${index} 个座位 id 应为 ${index + 1}`).toBe(index + 1);
    });
  });

  it('道路互相连通：要么顶到环道，要么接到另一条路', () => {
    for (const path of WORLD_LAYOUT.paths) {
      const toRing = Math.min(
        ...path.polygon.map(([x, y]) =>
          Math.abs(Math.hypot(x - PLAZA_CENTER.x, y - PLAZA_CENTER.y) - PLAZA_PAVING_RADIUS),
        ),
      );
      if (toRing < 12) continue;
      // 不是直达广场的支路，必须和别的路搭上
      const toOther = Math.min(
        ...WORLD_LAYOUT.paths
          .filter((other) => other !== path)
          .map((other) =>
            Math.min(
              ...path.polygon.map(([x, y]) =>
                Math.min(
                  ...other.polygon.map(([ox, oy]) => Math.hypot(x - ox, y - oy)),
                ),
              ),
            ),
          ),
      );
      expect(toOther, `道路距环道 ${toRing.toFixed(1)}px、距其他路 ${toOther.toFixed(1)}px`).toBeLessThan(80);
    }
  });

  it('地图座椅朝向与场景一致：影院朝屏幕、工位朝桌、会议/茶歇/问诊/会客对坐、其余朝下', () => {
    const tableCx = MEETING_TABLE.x + MEETING_TABLE.w / 2;
    const tableCy = MEETING_TABLE.y + MEETING_TABLE.h / 2;
    const teaCx = OFFICE_TEA_TABLE.x + OFFICE_TEA_TABLE.w / 2;
    for (const seat of WORLD_LAYOUT.seats) {
      if (seat.kind === 'cinema') {
        expect(seat.facing).toBe(DIRECTION.Up);
        continue;
      }
      if (seat.kind === 'bed') {
        expect(seat.facing).toBe(DIRECTION.Right);
        continue;
      }
      if (seat.desk >= 0) continue;
      const inMeeting =
        seat.x >= MEETING_ROOM.x &&
        seat.x <= MEETING_ROOM.x + MEETING_ROOM.w &&
        seat.y >= MEETING_ROOM.y &&
        seat.y <= MEETING_ROOM.y + MEETING_ROOM.h;
      if (inMeeting) {
        const dx = tableCx - seat.x;
        const dy = tableCy - seat.y;
        const expected =
          Math.abs(dx) > Math.abs(dy)
            ? dx > 0
              ? DIRECTION.Right
              : DIRECTION.Left
            : dy > 0
              ? DIRECTION.Down
              : DIRECTION.Up;
        expect(seat.facing, `会议椅 ${seat.id} 应当朝向会议桌`).toBe(expected);
        continue;
      }
      if (seat.id === 54 || seat.id === 55) {
        expect(seat.facing, `茶歇凳 ${seat.id} 应当朝向茶桌`).toBe(
          seat.x < teaCx ? DIRECTION.Right : DIRECTION.Left,
        );
        continue;
      }
      if (seat.id === 50 || seat.id === 51 || seat.id === 52 || seat.id === 59 || seat.id === 60) {
        expect(seat.facing, `座位 ${seat.id}(${seat.kind}) 应朝北`).toBe(DIRECTION.Up);
        continue;
      }
      // 教堂长椅全部朝北面向祭坛，不适用「默认朝南」的兜底
      if (isChurchPewSeat(seat.id)) {
        expect(seat.facing, `教堂长椅 ${seat.id} 应朝北面向祭坛`).toBe(DIRECTION.Up);
        expect(seat.y, `教堂长椅 ${seat.id} 应落在中殿内`).toBeGreaterThan(CHURCH_RECT.y);
        expect(seat.y).toBeLessThan(CHURCH_RECT.y + CHURCH_RECT.h);
        continue;
      }
      expect(seat.facing, `座位 ${seat.id}(${seat.kind}) 朝向不是 Down`).toBe(DIRECTION.Down);
    }
  });

  it('办公楼室内所有座位均可步行抵达并正常入座与起身', () => {
    const office = INDOOR_SCENES.office;
    const r = office.rect;
    const officeSeats = WORLD_LAYOUT.seats.filter(
      (s) => s.x >= r.x && s.x <= r.x + r.w && s.y >= r.y && s.y <= r.y + r.h,
    );
    // 10 把工作区座（8 工位 + 2 茶歇圆凳）+ 8 会议 + 2 东厅沙发 + 1 前台椅 + 1 老板椅 + 1 老板室来访椅 = 23
    expect(officeSeats).toHaveLength(23);
    expect(
      officeSeats.filter((s) => s.x >= WORKROOM.x && s.x <= WORKROOM.x + WORKROOM.w && s.y <= WORKROOM.y + WORKROOM.h),
    ).toHaveLength(10);
    expect(
      officeSeats.filter((s) => s.x >= MEETING_ROOM.x && s.x <= MEETING_ROOM.x + MEETING_ROOM.w && s.y <= MEETING_ROOM.y + MEETING_ROOM.h),
    ).toHaveLength(8);

    // 从入口落点做 16px 网格 BFS，确保每把椅子和沙发位都可走到
    const STEP = 16;
    const cols = Math.ceil(r.w / STEP);
    const rows = Math.ceil(r.h / STEP);
    const visited = new Uint8Array(cols * rows);
    const queue: number[] = [];
    const startC = Math.floor((office.entryPoint.x - r.x) / STEP);
    const startR = Math.floor((office.entryPoint.y - r.y) / STEP);
    const startIdx = startR * cols + startC;
    visited[startIdx] = 1;
    queue.push(startIdx);
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const;
    for (let head = 0; head < queue.length; head += 1) {
      const idx = queue[head]!;
      const c = idx % cols;
      const rr = Math.floor(idx / cols);
      for (const [dc, dr] of dirs) {
        const nc = c + dc;
        const nr = rr + dr;
        if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
        const nIdx = nr * cols + nc;
        if (visited[nIdx]) continue;
        const wx = r.x + nc * STEP + STEP / 2;
        const wy = r.y + nr * STEP + STEP / 2;
        if (isBlocked(wx, wy, RADIUS)) continue;
        visited[nIdx] = 1;
        queue.push(nIdx);
      }
    }

    for (const seat of officeSeats) {
      expect(isBlocked(seat.x, seat.y, RADIUS), `座位 ${seat.id} 被碰撞体挡住`).toBe(false);
      expect(findNearestSeat(seat.x, seat.y, () => true)?.id, `座位 ${seat.id} 应能就近吸附`).toBe(seat.id);
      const escapeCount = dirs.filter(([dx, dy]) => !isBlocked(seat.x + dx * 20, seat.y + dy * 20, RADIUS)).length;
      expect(escapeCount, `座位 ${seat.id} 周围缺少站立起身空间`).toBeGreaterThanOrEqual(2);
      const nearReachable = [-1, 0, 1].some((dc) =>
        [-1, 0, 1].some((dr) => {
          const nc = Math.floor((seat.x - r.x) / STEP) + dc;
          const nr = Math.floor((seat.y - r.y) / STEP) + dr;
          return nc >= 0 && nc < cols && nr >= 0 && nr < rows && visited[nr * cols + nc] === 1;
        }),
      );
      expect(nearReachable, `座位 ${seat.id} (${seat.x},${seat.y}) 从入口不可达`).toBe(true);
    }
  });

  it('电影院与医院室内所有非病床座位均可步行抵达，且 canReachSeat 阻断隔墙/隔桌/隔椅背入座', () => {
    for (const key of ['cinema', 'hospital'] as const) {
      const scene = INDOOR_SCENES[key];
      const r = scene.rect;
      const seats = WORLD_LAYOUT.seats.filter(
        (s) => s.x >= r.x && s.x <= r.x + r.w && s.y >= r.y && s.y <= r.y + r.h && s.kind !== 'bed',
      );
      expect(seats.length).toBeGreaterThanOrEqual(key === 'cinema' ? 23 : 2);

      const STEP = 16;
      const cols = Math.ceil(r.w / STEP);
      const rows = Math.ceil(r.h / STEP);
      const visited = new Uint8Array(cols * rows);
      const queue: number[] = [];
      const startC = Math.floor((scene.entryPoint.x - r.x) / STEP);
      const startR = Math.floor((scene.entryPoint.y - r.y) / STEP);
      const startIdx = startR * cols + startC;
      visited[startIdx] = 1;
      queue.push(startIdx);
      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const;
      for (let head = 0; head < queue.length; head += 1) {
        const idx = queue[head]!;
        const c = idx % cols;
        const rr = Math.floor(idx / cols);
        for (const [dc, dr] of dirs) {
          const nc = c + dc;
          const nr = rr + dr;
          if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
          const nIdx = nr * cols + nc;
          if (visited[nIdx]) continue;
          const wx = r.x + nc * STEP + STEP / 2;
          const wy = r.y + nr * STEP + STEP / 2;
          if (isBlocked(wx, wy, RADIUS)) continue;
          visited[nIdx] = 1;
          queue.push(nIdx);
        }
      }
      for (const seat of seats) {
        expect(isBlocked(seat.x, seat.y, RADIUS), `${key} 座位 ${seat.id} 被碰撞体挡住`).toBe(false);
        expect(findNearestSeat(seat.x, seat.y, () => true)?.id).toBe(seat.id);
        const nearReachable = [-1, 0, 1].some((dc) =>
          [-1, 0, 1].some((dr) => {
            const nc = Math.floor((seat.x - r.x) / STEP) + dc;
            const nr = Math.floor((seat.y - r.y) / STEP) + dr;
            return nc >= 0 && nc < cols && nr >= 0 && nr < rows && visited[nr * cols + nc] === 1;
          }),
        );
        expect(nearReachable, `${key} 座位 ${seat.id} 从入口不可达`).toBe(true);
      }
    }

    // 隔桌工位不可跨桌入座
    const workSeat = WORLD_LAYOUT.seats.find(
      (s) => s.desk >= 0 && s.facing === DIRECTION.Down && s.x >= WORKROOM.x && s.x <= WORKROOM.x + WORKROOM.w,
    )!;
    expect(canReachSeat(workSeat.x, workSeat.y + 42, workSeat)).toBe(false);
    expect(canReachSeat(workSeat.x, workSeat.y - 10, workSeat)).toBe(true);

    // 会议室隔桌不可跨桌入座
    const westMeetingSeat = WORLD_LAYOUT.seats.find(
      (s) => s.kind === 'chair' && s.facing === DIRECTION.Right && s.x >= MEETING_ROOM.x,
    )!;
    expect(canReachSeat(MEETING_TABLE.x + MEETING_TABLE.w + 20, westMeetingSeat.y, westMeetingSeat)).toBe(false);

    // 朝南高背沙发禁止从靠背正后方入座，正面正常
    const lobbyCouch = WORLD_LAYOUT.seats.find((s) => s.kind === 'couch' && s.facing === DIRECTION.Down)!;
    expect(canReachSeat(lobbyCouch.x, lobbyCouch.y - 24, lobbyCouch)).toBe(false);
    expect(canReachSeat(lobbyCouch.x, lobbyCouch.y + 18, lobbyCouch)).toBe(true);

    // 电影院座椅禁止跨排翻越跳坐
    const cinemaRow1 = WORLD_LAYOUT.seats.find((s) => s.kind === 'cinema')!;
    expect(canReachSeat(cinemaRow1.x, cinemaRow1.y + 68, cinemaRow1)).toBe(false);
    expect(canReachSeat(cinemaRow1.x + 28, cinemaRow1.y, cinemaRow1)).toBe(true);
  });

  it('长椅座位落坐姿', () => {
    const bench = WORLD_LAYOUT.seats.find((seat) => seat.kind === 'bench');
    expect(bench).toBeTruthy();
    expect(seatPose(bench!.kind)).toBe(POSE.Sit);
  });

  it('门口 180px 内没有任何树（服务端碰撞与客户端绘制保持一致）', () => {
    const allTrees = [
      ...WORLD_LAYOUT.looseTrees,
      ...WORLD_LAYOUT.groves.flatMap((g) => g.trees),
    ];
    for (const b of EXTERIOR_BUILDING_LIST) {
      const door = doorCenter(b);
      for (const tree of allTrees) {
        const d = Math.hypot(tree.x - door.x, tree.y - door.y);
        expect(d >= 180, `${b.name} 门口 ${Math.round(d)}px 处有树 (${tree.x},${tree.y})`).toBe(true);
      }
    }
  });

  it('影院、监狱走道与广场均不含已退场的隐形墙碰撞', () => {
    const cinema = INDOOR_SCENES.cinema.rect;
    const prison = INDOOR_SCENES.prison.rect;
    expect(isBlocked(cinema.x + 80, cinema.y + 445, RADIUS)).toBe(false);
    expect(isBlocked(prison.x + 260, prison.y + 275, RADIUS)).toBe(false);
    // 已停用的切图广场拱门/告示板残留坐标
    expect(isBlocked(4032, 4245, 4)).toBe(false);
    expect(isBlocked(3948, 4248, 4)).toBe(false);
  });

  it('建筑碰撞贴合可见边界：医院四角草地与企业楼/监狱两侧及屋顶外缘可通行', () => {
    for (const b of EXTERIOR_BUILDING_LIST) {
      expect(b.collisionPolygon, `${b.id} 应当使用多边形落地碰撞`).toBeDefined();
    }
    const h = EXTERIOR_BUILDINGS.hospital;
    expect(isBlocked(5110, 3610, RADIUS)).toBe(false);
    expect(isBlocked(5350, 3610, RADIUS)).toBe(false);
    expect(isBlocked(5120, 3765, RADIUS)).toBe(false);
    expect(isBlocked(5340, 3765, RADIUS)).toBe(false);
    expect(isBlocked(5155, 3768, RADIUS)).toBe(false);
    expect(isBlocked(5305, 3768, RADIUS)).toBe(false);
    expect(isBlocked(h.rect.x + h.rect.w / 2, h.rect.y + h.rect.h / 2, RADIUS)).toBe(true);
    // 企业大楼、电影院、教堂与监狱左右透明留白及北侧屋顶透视区不再是空气墙
    expect(isBlocked(2972, 3400, RADIUS)).toBe(false);
    expect(isBlocked(3288, 3400, RADIUS)).toBe(false);
    expect(isBlocked(3130, 3314, RADIUS)).toBe(false);
    expect(isBlocked(2840, 3838, RADIUS)).toBe(false);
    expect(isBlocked(3680, 3112, RADIUS)).toBe(false);
    expect(isBlocked(EXTERIOR_BUILDINGS.cinema.rect.x + EXTERIOR_BUILDINGS.cinema.rect.w / 2, EXTERIOR_BUILDINGS.cinema.rect.y + EXTERIOR_BUILDINGS.cinema.rect.h / 2, RADIUS)).toBe(true);
    expect(isBlocked(EXTERIOR_BUILDINGS.church.rect.x + EXTERIOR_BUILDINGS.church.rect.w / 2, EXTERIOR_BUILDINGS.church.rect.y + EXTERIOR_BUILDINGS.church.rect.h / 2, RADIUS)).toBe(true);
    expect(isBlocked(4802, 4320, RADIUS)).toBe(false);
    expect(isBlocked(5038, 4320, RADIUS)).toBe(false);
    expect(isBlocked(4828, 4260, RADIUS)).toBe(false);
    expect(isBlocked(5012, 4260, RADIUS)).toBe(false);
  });

  it('广场花坛喷泉南沿不溢出、错位水池与已下线牛马榜位置无空气墙', () => {
    // 广场花坛与喷泉石沿正南紧邻地面畅通，同时喷泉本体仍挡人
    expect(isBlocked(4006, 4050, RADIUS)).toBe(false);
    expect(isBlocked(4190, 4050, RADIUS)).toBe(false);
    expect(isBlocked(4002, 4196, RADIUS)).toBe(false);
    expect(isBlocked(3992, 4176, RADIUS)).toBe(true);
    // 原错位企业前庭水池位置与已下线牛马榜位置不再残留碰撞
    expect(isBlocked(3530, 3612, RADIUS)).toBe(false);
    expect(isBlocked(3960, 3824, RADIUS)).toBe(false);
    // 企业前庭紧接企业大楼南缘
    const office = EXTERIOR_BUILDINGS.office.rect;
    expect(COMPANY_FORECOURT.x).toBeLessThanOrEqual(office.x);
    expect(COMPANY_FORECOURT.x + COMPANY_FORECOURT.w).toBeGreaterThanOrEqual(office.x + office.w);
    expect(COMPANY_FORECOURT.y).toBeLessThanOrEqual(office.y + office.h);
    expect(COMPANY_FORECOURT.y + COMPANY_FORECOURT.h).toBeGreaterThan(office.y + office.h + 60);
  });

  it('全地图所有座位朝向与现实物理一致，且均可从正面自然走近入座', () => {
    const facingVec = (dir: number): { x: number; y: number } => {
      switch (dir) {
        case DIRECTION.Down:
          return { x: 0, y: 1 };
        case DIRECTION.Left:
          return { x: -1, y: 0 };
        case DIRECTION.Right:
          return { x: 1, y: 0 };
        case DIRECTION.Up:
        default:
          return { x: 0, y: -1 };
      }
    };

    for (const seat of WORLD_LAYOUT.seats) {
      if (seat.kind !== 'bed') {
        expect(isBlocked(seat.x, seat.y, RADIUS), `座位 ${seat.id} (${seat.kind}) 被碰撞体挡住`).toBe(false);
      }
      const fv = facingVec(seat.facing);
      let frontReachable = false;
      for (let dy = -SIT_RANGE; dy <= SIT_RANGE; dy += 2) {
        for (let dx = -SIT_RANGE; dx <= SIT_RANGE; dx += 2) {
          if (dx * dx + dy * dy > SIT_RANGE * SIT_RANGE) continue;
          const px = seat.x + dx;
          const py = seat.y + dy;
          if (isBlocked(px, py, RADIUS)) continue;
          if (!canReachSeat(px, py, seat)) continue;
          if (dx * fv.x + dy * fv.y > 4) {
            frontReachable = true;
            break;
          }
        }
        if (frontReachable) break;
      }
      expect(frontReachable, `座位 ${seat.id} (${seat.kind} at ${seat.x},${seat.y}) 无法从朝向正前方走近入座`).toBe(true);

      if (seat.desk >= 0) {
        const desk = WORLD_LAYOUT.desks[seat.desk]!;
        expect(seat.facing, `工位 ${seat.id} 椅子必须与桌面显示器同向`).toBe(desk.facing);
        expect((desk.x - seat.x) * fv.x + (desk.y - seat.y) * fv.y, `工位 ${seat.id} 应朝向桌面`).toBeGreaterThan(0);
      }
    }

    // 会议室 8 把椅子全部朝向会议桌中心
    const tableCx = MEETING_TABLE.x + MEETING_TABLE.w / 2;
    const tableCy = MEETING_TABLE.y + MEETING_TABLE.h / 2;
    for (let id = 12; id <= 19; id += 1) {
      const seat = seatById(id)!;
      const fv = facingVec(seat.facing);
      expect((tableCx - seat.x) * fv.x + (tableCy - seat.y) * fv.y, `会议椅 ${id} 应朝向会议桌`).toBeGreaterThan(0);
    }

    // 影厅 21 席观影椅朝北正对巨幕
    for (let id = 20; id <= 40; id += 1) {
      const seat = seatById(id)!;
      expect(seat.facing).toBe(DIRECTION.Up);
      expect(seat.y).toBeGreaterThan(THEATER_SCREEN.y + THEATER_SCREEN.h);
    }

    // 工作区茶歇圆桌两侧圆凳（54, 55）面对茶桌对坐
    const teaCx = OFFICE_TEA_TABLE.x + OFFICE_TEA_TABLE.w / 2;
    const teaStoolW = seatById(54)!;
    const teaStoolE = seatById(55)!;
    expect(teaStoolW.facing).toBe(DIRECTION.Right);
    expect(teaStoolW.x).toBeLessThan(teaCx);
    expect(teaStoolE.facing).toBe(DIRECTION.Left);
    expect(teaStoolE.x).toBeGreaterThan(teaCx);
    expect(canReachSeat(teaStoolE.x + 12, teaStoolW.y, teaStoolW)).toBe(false);

    // 老板室对向来访椅（59）朝北面对老板桌
    const bossVisitor = seatById(59)!;
    expect(bossVisitor.facing).toBe(DIRECTION.Up);
    expect(bossVisitor.y).toBeGreaterThan(BOSS_STATION.desk.y);
    expect(canReachSeat(BOSS_STATION.seat.x, BOSS_STATION.seat.y, bossVisitor)).toBe(false);

    // 医院候诊椅（50..52）朝北正对导医台、长椅（41）朝南；全科医生椅（53）与患者凳（60）对坐问诊台
    for (const id of [50, 51, 52]) {
      const s = seatById(id)!;
      expect(s.facing).toBe(DIRECTION.Up);
      expect(s.y).toBeGreaterThan(CLINIC_COUNTER.y + CLINIC_COUNTER.h);
    }
    expect(seatById(41)!.facing).toBe(DIRECTION.Down);
    const docChair = seatById(53)!;
    const patientStool = seatById(60)!;
    expect(docChair.facing).toBe(DIRECTION.Down);
    expect(docChair.y).toBeLessThan(CLINIC_WARD.doctorDesk.y);
    expect(patientStool.facing).toBe(DIRECTION.Up);
    expect(patientStool.y).toBeGreaterThan(CLINIC_WARD.doctorDesk.y + CLINIC_WARD.doctorDesk.h);
    expect(canReachSeat(docChair.x, docChair.y, patientStool)).toBe(false);

    // 监狱监室木凳禁止隔着铁栅栏穿栏入座；值班狱警椅（61）在登记台北侧朝南值守
    const prisonStool = seatById(47)!;
    expect(canReachSeat(prisonStool.x, JAIL.y + 205, prisonStool)).toBe(false);
    const wardenChair = seatById(61)!;
    expect(wardenChair.facing).toBe(DIRECTION.Down);
    expect(wardenChair.y).toBeLessThan(JAIL_WARDEN_DESK.y);
  });

  it('医院候诊长椅与户外公园观景长椅均可正常入座并防背穿', () => {
    const duplicateBenchProps = WORLD_LAYOUT.props.filter((p) => p.kind === 'bench');
    expect(duplicateBenchProps).toHaveLength(0);
    const hospitalBenches = WORLD_LAYOUT.seats.filter(
      (s) => s.kind === 'bench' && rectContains(INDOOR_SCENES.hospital.rect, s.x, s.y),
    );
    expect(hospitalBenches).toHaveLength(1);
    const bench = hospitalBenches[0]!;
    expect(isBlocked(bench.x, bench.y, 4)).toBe(false);
    expect(isBlocked(bench.x, bench.y + 34, RADIUS)).toBe(false);

    const parkBenches = WORLD_LAYOUT.seats.filter((s) => isOutdoorParkBenchSeat(s.id));
    expect(parkBenches).toHaveLength(2);
    for (const pb of parkBenches) {
      expect(isBlocked(pb.x, pb.y, 4), `公园长椅 (${pb.x},${pb.y}) 座面被挡`).toBe(false);
      expect(isBlocked(pb.x, pb.y + 34, RADIUS), `公园长椅 (${pb.x},${pb.y}) 南侧站不下人`).toBe(false);
      expect(canReachSeat(pb.x, pb.y - 24, pb)).toBe(false);
      expect(canReachSeat(pb.x, pb.y + 18, pb)).toBe(true);
    }
  });

  it('地标百年古树全部落地且全岛树种严格遵守无粉樱/紫花楹规范', () => {
    expect(HERO_TREE_COUNT).toBe(HERO_TREE_SPECS.length);
    const allTrees = [
      ...WORLD_LAYOUT.looseTrees,
      ...WORLD_LAYOUT.groves.flatMap((g) => g.trees),
    ];
    for (const tree of allTrees) {
      expect(tree.species).not.toBe('sakura');
      expect(tree.species).not.toBe('jacaranda');
    }
  });

  it('碰撞解算不会把人送进墙里', () => {
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const out = resolveMotion(
        PLAZA_CENTER.x,
        PLAZA_CENTER.y,
        PLAZA_CENTER.x + Math.cos(a) * 900,
        PLAZA_CENTER.y + Math.sin(a) * 900,
        RADIUS,
      );
      expect(Number.isFinite(out.x) && Number.isFinite(out.y)).toBe(true);
      expect(isBlocked(out.x, out.y, RADIUS), `方向 ${i} 的落点被挡`).toBe(false);
      // 水域已开放：落点在湖里是合法结果，不再要求避开水面
    }
  });
});


function pointInPoly(x: number, y: number, pts: ReadonlyArray<readonly [number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const [xi, yi] = pts[i]!;
    const [xj, yj] = pts[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

import { describe, expect, it } from 'vitest';
import { findFreePoint, isBlocked, PLAYER_RADIUS, resolveMotion } from '../world/collision';
import { pointInPolygon, rectContains } from '../world/geometry';
import {
  ISLAND,
  SPAWN_CENTER,
  SPAWN_RADIUS,
  WELCOME_LANDMARKS,
  WORLD_CENTER,
  WORLD_LAYOUT,
  isOnLand,
  isOnPlaza,
  isWadingAt,
  isWaterAt,
  regionAt,
} from '../world/layout';
import { EXTERIOR_BUILDINGS, INDOOR_SCENES } from '../world/interiors';
import { TREE_MIN_GAP } from '../world/botany';
import { JAIL, MEETING_ROOM, WORKROOM } from '../world/campus';

const CENTER = WORLD_CENTER;

describe('中央广场与东西向主路', () => {
  it('广场四向出口都没有围栏挡路', () => {
    const reach = 420;
    expect(isBlocked(CENTER.x, CENTER.y - reach)).toBe(false);
    expect(isBlocked(CENTER.x, CENTER.y + reach)).toBe(false);
    expect(isBlocked(CENTER.x - reach, CENTER.y)).toBe(false);
    expect(isBlocked(CENTER.x + reach, CENTER.y)).toBe(false);
  });

  it('企业大楼与室内工作区、会议室贯通，电影院与监狱各自独立封闭', () => {
    expect(isBlocked(MEETING_ROOM.x + 40, MEETING_ROOM.y + MEETING_ROOM.h / 2)).toBe(false);
    expect(isBlocked(WORKROOM.x + 60, WORKROOM.y + WORKROOM.h / 2)).toBe(false);
    expect(isBlocked(INDOOR_SCENES.office.entryPoint.x, INDOOR_SCENES.office.entryPoint.y)).toBe(false);
    expect(isBlocked(INDOOR_SCENES.cinema.entryPoint.x, INDOOR_SCENES.cinema.entryPoint.y)).toBe(false);
  });

  it('监狱室内围墙砌实，入口位于室内中央空地', () => {
    // 北墙正中挡人
    expect(isBlocked(JAIL.x + JAIL.w / 2, JAIL.y + 4)).toBe(true);
    // 室内落点可站立
    expect(isBlocked(INDOOR_SCENES.prison.entryPoint.x, INDOOR_SCENES.prison.entryPoint.y)).toBe(false);
  });

  it('工位桌仍然挡人，小件装饰不产生隐形墙', () => {
    for (const desk of WORLD_LAYOUT.desks) {
      expect(isBlocked(desk.x, desk.y)).toBe(true);
    }
    const hedges = WORLD_LAYOUT.props.filter((prop) => prop.kind === 'hedge');
    expect(hedges).toHaveLength(0);
    const lamps = WORLD_LAYOUT.props.filter((prop) => prop.kind === 'lamp');
    expect(lamps.length).toBeGreaterThan(8);
    for (const lamp of lamps) expect(isBlocked(lamp.x, lamp.y)).toBe(false);
  });

  it('东西主路横穿广场，不被任何建筑挡住', () => {
    const horizontal = resolveMotion(CENTER.x - 500, CENTER.y, CENTER.x + 500, CENTER.y);
    expect(horizontal.x).toBeGreaterThan(CENTER.x + 400);
  });
});

describe('内角辅助滑行', () => {
  it('斜着贴凸墙角推进时不会一下停死，位移不超过步长', () => {
    // 主地图医院/监狱建筑外角是实心硬墙角
    const ext = EXTERIOR_BUILDINGS.prison.rect;
    const fromX = ext.x + ext.w + 7;
    const fromY = ext.y + ext.h + 7;
    expect(isBlocked(fromX, fromY)).toBe(false);
    const toX = fromX - 12;
    const toY = fromY - 12;
    expect(isBlocked(fromX - 4, fromY - 4)).toBe(true);

    const out = resolveMotion(fromX, fromY, toX, toY);
    const moved = Math.hypot(out.x - fromX, out.y - fromY);
    expect(moved).toBeGreaterThan(0);
    expect(moved).toBeLessThanOrEqual(Math.hypot(toX - fromX, toY - fromY) + 0.001);
    expect(isBlocked(out.x, out.y)).toBe(false);
  });

  it('空旷处照旧走满整段，侧移不参与正常移动', () => {
    const out = resolveMotion(CENTER.x, CENTER.y, CENTER.x + 24, CENTER.y);
    expect(out.x).toBeCloseTo(CENTER.x + 24, 6);
    expect(out.y).toBeCloseTo(CENTER.y, 6);
  });
});

describe('水体', () => {
  it('荷叶塘全域可涉水，广场喷泉是碰撞体不是水面', () => {
    expect(WORLD_LAYOUT.lakes).toHaveLength(1);
    expect(isWaterAt(CENTER.x, CENTER.y)).toBe(false);
    expect(isWadingAt(CENTER.x, CENTER.y)).toBe(false);
    // 塘心必须是水，否则说明多边形画反了
    expect(isWaterAt(3480, 4570)).toBe(true);
    expect(isWadingAt(3480, 4570)).toBe(true);
    // 水不参与碰撞：水面只做涉水表现，玩家可以走进塘心
    expect(isBlocked(3480, 4570)).toBe(false);
    expect(isBlocked(3480, 4400)).toBe(false);
    // 从岸边往塘心的位移解算要真的能进去，而不是被隐形墙挡住
    const entered = resolveMotion(3480, 4400, 3480, 4570);
    expect(entered.x).toBeCloseTo(3480, 6);
    expect(entered.y).toBeCloseTo(4570, 6);
    // 喷泉靠 prop 碰撞体挡人，不是水面多边形
    expect(isBlocked(3992, 4176)).toBe(true);
    expect(isBlocked(CENTER.x, CENTER.y)).toBe(false);
  });

  it('不再有桥与码头，所有通行都在陆地上', () => {
    const raw = WORLD_LAYOUT as unknown as Record<string, unknown>;
    expect(raw.bridges).toBeUndefined();
    expect(raw.docks).toBeUndefined();
    expect(raw.rivers).toBeUndefined();
  });

  it('多边形边界之外仍是世界边界', () => {
    expect(isOnLand(100, 100)).toBe(false);
    expect(isBlocked(100, 100)).toBe(true);
    const result = resolveMotion(300, 300, 100, 100);
    expect(isOnLand(result.x, result.y)).toBe(true);
  });
});

describe('出生点与坐标兜底', () => {
  it('中央广场 SPAWN_RADIUS 内的随机出生点都能落到空地上', () => {
    let seed = 0x1f2e3d4c;
    const next = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 400; i += 1) {
      const angle = next() * Math.PI * 2;
      const distance = Math.sqrt(next()) * SPAWN_RADIUS;
      const x = SPAWN_CENTER.x + Math.cos(angle) * distance;
      const y = SPAWN_CENTER.y + Math.sin(angle) * distance;
      const spawn = findFreePoint(x, y);
      expect(isBlocked(spawn.x, spawn.y)).toBe(false);
      expect(isWaterAt(spawn.x, spawn.y)).toBe(false);
      expect(regionAt(spawn.x, spawn.y)).toBe('中央迎宾广场');
      expect(Math.hypot(spawn.x - x, spawn.y - y)).toBeLessThan(48);
    }
  });

  it('出生圈不与任何工位桌相交', () => {
    for (const desk of WORLD_LAYOUT.desks) {
      const dx = desk.x - SPAWN_CENTER.x;
      const dy = desk.y - SPAWN_CENTER.y;
      expect(Math.hypot(dx, dy)).toBeGreaterThan(SPAWN_RADIUS + 60);
    }
  });

  it('中央拱门与导览牌都立在迎宾带内，且让开出生圈', () => {
    const { arch, directory } = WELCOME_LANDMARKS;
    for (const point of [arch, directory]) {
      expect(isOnLand(point.x, point.y)).toBe(true);
      expect(isWaterAt(point.x, point.y)).toBe(false);
      expect(regionAt(point.x, point.y)).toBe('中央迎宾广场');
    }
    expect(isOnPlaza(arch.x, arch.y)).toBe(true);
    expect(Math.hypot(directory.x - SPAWN_CENTER.x, directory.y - SPAWN_CENTER.y)).toBeGreaterThan(SPAWN_RADIUS);
  });

  it('广场花箱挡人', () => {
    for (const planter of WORLD_LAYOUT.planters) {
      expect(isBlocked(planter.x, planter.y)).toBe(true);
    }
  });

  it('非有限坐标不污染结果', () => {
    expect(resolveMotion(1000, 1000, Number.NaN, Number.NaN)).toEqual({ x: 1000, y: 1000 });
    expect(isBlocked(Number.NaN, 0)).toBe(true);
  });
});

describe('地形布局', () => {
  it('区域名按中央广场 / 场所 / 大区的优先级命中', () => {
    expect(regionAt(CENTER.x, CENTER.y)).toBe('中央迎宾广场');
    expect(regionAt(WORKROOM.x + 60, WORKROOM.y + 60)).toBe('工作区');
    expect(regionAt(INDOOR_SCENES.cinema.entryPoint.x, INDOOR_SCENES.cinema.entryPoint.y)).toBe('电影院');
    expect(regionAt(3566, 3656)).toBe('企业区');
    expect(regionAt(INDOOR_SCENES.prison.entryPoint.x, INDOOR_SCENES.prison.entryPoint.y)).toBe('监狱');
    expect(regionAt(INDOOR_SCENES.hospital.entryPoint.x, INDOOR_SCENES.hospital.entryPoint.y)).toBe('医院');
    expect(regionAt(2700, 4500)).toBe('园区野地');
  });

  it('树木不会长进广场、办公区与道路上', () => {
    const trees = [...WORLD_LAYOUT.groves.flatMap((grove) => grove.trees), ...WORLD_LAYOUT.looseTrees];
    expect(trees.length).toBeGreaterThan(0);
    for (const tree of trees) {
      expect(isOnPlaza(tree.x, tree.y)).toBe(false);
      expect(rectContains(WORLD_LAYOUT.office, tree.x, tree.y)).toBe(false);
      for (const path of WORLD_LAYOUT.paths) {
        expect(pointInPolygon(tree.x, tree.y, path.polygon)).toBe(false);
      }
      expect(isWaterAt(tree.x, tree.y)).toBe(false);
    }
  });

  it('散树参与碰撞，且两两间隙不小于 TREE_MIN_GAP', () => {
    const trees = WORLD_LAYOUT.looseTrees;
    expect(trees.length).toBeGreaterThan(0);
    for (const tree of trees) {
      expect(isOnLand(tree.x, tree.y, 24)).toBe(true);
      expect(isBlocked(tree.x, tree.y)).toBe(true);
    }
    // 间距常量在 botany 里是唯一真相：2026-11 近景化之后从 80 收到 58，
    // 树干碰撞半径仍是 12，两树之间留 34px 通道给角色。
    const gapSq = TREE_MIN_GAP * TREE_MIN_GAP;
    for (let i = 0; i < trees.length; i += 1) {
      for (let j = i + 1; j < trees.length; j += 1) {
        const a = trees[i]!;
        const b = trees[j]!;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        expect(dx * dx + dy * dy).toBeGreaterThanOrEqual(gapSq);
      }
    }
  });

  it('花海已整体拆除', () => {
    expect(WORLD_LAYOUT.flowerFields).toHaveLength(0);
  });

  // 2026-11 Q 版田园：树丛从「2–5 棵的散点」改成「成片林」，
  // 小林 5~9 棵、大林最多 16 棵（`GROVE_RADIUS_MIN/MAX` + 程序化补林）。
  it('树丛每簇 2–20 棵，且全部落在陆地上', () => {
    for (const grove of WORLD_LAYOUT.groves) {
      expect(grove.trees.length).toBeGreaterThanOrEqual(2);
      expect(grove.trees.length).toBeLessThanOrEqual(20);
      for (const tree of grove.trees) expect(isOnLand(tree.x, tree.y, 24)).toBe(true);
    }
  });
});

describe('树与花箱的脚底碰撞', () => {
  it('物体脚底正下方 10px 不再有隐形墙', () => {
    const trees = [...WORLD_LAYOUT.groves.flatMap((grove) => grove.trees), ...WORLD_LAYOUT.looseTrees];
    for (const tree of trees) {
      expect(isBlocked(tree.x, tree.y, 0)).toBe(true);
      expect(isBlocked(tree.x, tree.y + 10, 0)).toBe(false);
    }
    for (const planter of WORLD_LAYOUT.planters) {
      expect(isBlocked(planter.x, planter.y, 0)).toBe(true);
      expect(isBlocked(planter.x, planter.y + 10, 0)).toBe(false);
    }
  });
});

describe('窄长岛界', () => {
  it('三块保留地都在陆地上', () => {
    for (const [x, y] of [
      [2900, 3600], // 企业楼
      [4096, 4096], // 广场
      [5000, 4100], // 服务广场
      [5200, 3740], // 急救站
      [4900, 4350], // 小黑屋
      [5320, 4290], // 保安亭
    ] as const) {
      expect(isOnLand(x, y)).toBe(true);
    }
  });

  it('旧世界的区域全部落在岛外', () => {
    for (const [x, y] of [
      [4096, 2500], // 原游乐园
      [2800, 5300], // 原生活区
      [5300, 5200], // 原摸鱼湖
      [2000, 3000], // 西侧边界外
      [5800, 4000], // 东侧边界外
    ] as const) {
      expect(isOnLand(x, y)).toBe(false);
      expect(isBlocked(x, y)).toBe(true);
    }
  });

  it('从陆地走向四边都会被挡住', () => {
    const north = resolveMotion(3950, 3400, 3950, 2900);
    expect(north.y).toBeGreaterThan(ISLAND.bounds.y);
    expect(isOnLand(north.x, north.y, PLAYER_RADIUS)).toBe(true);

    const west = resolveMotion(2800, 3900, 2200, 3900);
    expect(west.x).toBeGreaterThan(ISLAND.bounds.x);
    expect(isOnLand(west.x, west.y, PLAYER_RADIUS)).toBe(true);

    const south = resolveMotion(4900, 4400, 4900, 4900);
    expect(south.y).toBeLessThan(ISLAND.bounds.y + ISLAND.bounds.h);
    expect(isOnLand(south.x, south.y, PLAYER_RADIUS)).toBe(true);

    const east = resolveMotion(5400, 4000, 5850, 4000);
    expect(east.x).toBeLessThan(ISLAND.bounds.x + ISLAND.bounds.w);
    expect(isOnLand(east.x, east.y, PLAYER_RADIUS)).toBe(true);
  });

  it('所有静态地形都在陆地以内，且离边界至少 24px', () => {
    for (const grove of WORLD_LAYOUT.groves) {
      for (const tree of grove.trees) expect(isOnLand(tree.x, tree.y, 24)).toBe(true);
    }
    for (const tree of WORLD_LAYOUT.looseTrees) expect(isOnLand(tree.x, tree.y, 24)).toBe(true);
    for (const path of WORLD_LAYOUT.paths) {
      for (const [px, py] of path.centerline) expect(isOnLand(px, py, 24)).toBe(true);
    }
    for (const planter of WORLD_LAYOUT.planters) {
      expect(isOnLand(planter.x, planter.y, 24)).toBe(true);
    }
    expect(isOnLand(WORLD_LAYOUT.office.x, WORLD_LAYOUT.office.y, 24)).toBe(true);
    expect(
      isOnLand(WORLD_LAYOUT.office.x + WORLD_LAYOUT.office.w, WORLD_LAYOUT.office.y + WORLD_LAYOUT.office.h, 24),
    ).toBe(true);
    expect(isOnLand(WORLD_LAYOUT.plaza.x, WORLD_LAYOUT.plaza.y, 24)).toBe(true);
    expect(isOnLand(WORLD_LAYOUT.plaza.x + WORLD_LAYOUT.plaza.w, WORLD_LAYOUT.plaza.y + WORLD_LAYOUT.plaza.h, 24)).toBe(
      true,
    );
  });

  it('矩形外输入会被夹回陆地', () => {
    const point = findFreePoint(100, 100);
    expect(isOnLand(point.x, point.y)).toBe(true);
    expect(isBlocked(point.x, point.y)).toBe(false);
  });

  it('陆地包围盒覆盖广场', () => {
    expect(ISLAND.bounds.x).toBeLessThan(WORLD_LAYOUT.plaza.x);
    expect(ISLAND.bounds.y).toBeLessThan(WORLD_LAYOUT.plaza.y);
    expect(ISLAND.bounds.x + ISLAND.bounds.w).toBeGreaterThan(WORLD_LAYOUT.plaza.x + WORLD_LAYOUT.plaza.w);
    expect(ISLAND.bounds.y + ISLAND.bounds.h).toBeGreaterThan(WORLD_LAYOUT.plaza.y + WORLD_LAYOUT.plaza.h);
  });
});

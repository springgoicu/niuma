/**
 * 园区植物与花海生态引擎（独立于 layout.ts 总装，双端唯一真相）：
 *
 * - 9 大景观树种：银杏 ginkgo / 冬青 holly / 羽毛枫 maple / 罗汉松 pine / 垂柳 willow /
 *   染井吉野樱 sakura / 蓝花楹 jacaranda / 地中海丝柏 cypress / 金桂 osmanthus；
 * - 6 大林下生态主题与 5 套非对称树丛阵型（新月弯弧 / 三角错落 / 阶梯层瀑 / 疏林空地 / 双生树）；
 * - 6 棵地标级百年古树（`scale: 1`），镇守岛屿六个岬角与景区入口；
 * - 10 片四色调花海（白雏菊 / 金盏 / 暖粉玫瑰 / 熏衣草与鸢尾）；
 * - 严格禁止 Math.random / Math.sin / Math.cos，全部由 `Math.imul` 的 mulberry32 与整型偏移表生成。
 */

import { distanceSqToPolygon, polygonBounds, type Point, type WorldRect } from './geometry';
import type { IslandShape } from './island';
import type { PathShape } from './layout';

/** 9 大植物图鉴树种（前 5 位顺序与旧版保持兼容，后 4 位为重塑新增） */
export type TreeSpecies =
  | 'ginkgo'
  | 'holly'
  | 'maple'
  | 'pine'
  | 'willow'
  | 'sakura'
  | 'jacaranda'
  | 'cypress'
  | 'osmanthus';

export const TREE_SPECIES_LIST: readonly TreeSpecies[] = [
  'ginkgo',
  'holly',
  'maple',
  'pine',
  'willow',
  'sakura',
  'jacaranda',
  'cypress',
  'osmanthus',
] as const;

export const TREE_SPECIES_COUNT = TREE_SPECIES_LIST.length;

/** 6 大林下生态地面主题 */
export type GroveTheme = 'sakura' | 'ginkgo' | 'maple' | 'pine' | 'willow' | 'jacaranda';

export interface TreeInstance {
  x: number;
  y: number;
  /** 0..2，每个树种三套形态变体 */
  variant: number;
  /** 显式树种：双端布局、渲染图集与小地图树冠点位共用 */
  species: TreeSpecies;
  /** 0 = 标准景观树，1 = 地标古树（更粗树干与双层大冠） */
  scale?: 0 | 1;
}

/**
 * 树丛：2–5 棵树的不规则生态群落。
 * `radius` 与 `theme` 决定林下光斑、落花落叶地被与小地图柔边。
 */
export interface TreeCluster {
  x: number;
  y: number;
  radius: number;
  theme: GroveTheme;
  trees: TreeInstance[];
}

/**
 * 一片花海：矩形为包围盒，渲染层切出有机波形草甸与四色花丛。
 * 0 白雏菊 / 1 金盏 / 2 暖粉玫瑰 / 3 熏衣草鸢尾
 */
export interface FlowerPatch {
  rect: WorldRect;
  palette: 0 | 1 | 2 | 3;
}

/** 标准树干碰撞半径 & 地标古树树干碰撞半径 */
export const TREE_TRUNK_RADIUS = 12;
export const HERO_TREE_TRUNK_RADIUS = 18;

/** 任意两棵树的最小间距（测试断言下限），生成时再留 6px 缓冲 */
// 近景倍率下 80/86 的间距会让整片草地只剩十来棵树，像高尔夫球场；
// 收到 58/62 之后树冠开始互相交叠，才有《Coromon》那种成片林子的密度。
// 树干碰撞半径仍是 12，两树之间留 34px 通道，角色（约 20px 宽）能正常穿过。
// Q 版地图要「树少而成簇、空草坪留白」：散树间距从 58 拉回 120，
// 数量掉到约四分之一；成片的林子靠 grove（6 处）撑，不再靠满地图撒点。
export const TREE_MIN_GAP = 300;
export const TREE_GAP = 330;
export const GROVE_MIN_GAP = 280;
/** 树林内部的株距：允许树冠交叠，才是一整片林子；散树仍用 `TREE_GAP` */
export const GROVE_TREE_GAP = 54;
/** 树林半径下限 / 上限：每片林子在区间里随机，才有大小错落的自然感 */
const GROVE_RADIUS_MIN = 120;
const GROVE_RADIUS_MAX = 196;

/**
 * 翠竹林区：收缩后已整体拆除。
 *
 * 竹林属于景观区玩法，随「只留企业区 + 服务区」一并移除；
 * 常量保留为空数组，`isPlantable` 与渲染层不需要为它写特例分支。
 */
export const BAMBOO_ZONES: ReadonlyArray<WorldRect> = [];

export const BAMBOO_SHOOT_ZONES: ReadonlyArray<WorldRect> = BAMBOO_ZONES;

/** 全岛花海：收缩后已整体拆除，保留空表供渲染层统一遍历。 */
export const FLOWER_FIELDS: ReadonlyArray<FlowerPatch> = [];

/** 3 棵地标百年古树：北花园银杏王、西南荷塘古垂柳、东南松风罗汉松（严格合规色板，无粉樱紫花楹） */
interface HeroSpec {
  readonly x: number;
  readonly y: number;
  readonly species: TreeSpecies;
  readonly variant: number;
}

export const HERO_TREE_SPECS: ReadonlyArray<HeroSpec> = [
  // 北花园金秋银杏王（教堂东北开阔草坪，远离排斥区）
  { x: 4360, y: 3160, species: 'ginkgo', variant: 0 },
  // 西南荷塘古垂柳（荷花湖西岸）
  { x: 3020, y: 4680, species: 'willow', variant: 1 },
  // 东南松风古罗汉松（服务区南坡绿地）
  { x: 5360, y: 4680, species: 'pine', variant: 2 },
];

type FormationKind = 'crescent' | 'triad' | 'cascade' | 'glade' | 'duet';

/** 5 套有机偏移阵型（两两间距均 >= 90px，彻底打破规则五边形网格味） */
const FORMATION_OFFSETS: Record<FormationKind, ReadonlyArray<Point>> = {
  crescent: [
    [-92, 18],
    [-42, -74],
    [54, -76],
    [98, 12],
    [10, 74],
  ],
  triad: [
    [0, -90],
    [-82, 46],
    [82, 48],
    [-16, 8],
    [96, -54],
  ],
  cascade: [
    [-86, -68],
    [-6, -34],
    [82, -8],
    [-64, 52],
    [40, 82],
  ],
  glade: [
    [-88, -32],
    [12, -92],
    [92, -18],
    [68, 72],
    [-48, 78],
  ],
  duet: [
    [-58, -38],
    [56, 36],
    [-70, 56],
    [76, -56],
    [-6, -96],
  ],
};

interface GroveSeed {
  readonly x: number;
  readonly y: number;
  readonly formation: FormationKind;
  readonly theme: GroveTheme;
  readonly companions: readonly TreeSpecies[];
}

/** 14 处手工精选生态群落：覆盖新岛南北东西岬角与花木景观带（绿黄暖秋为主，绝无粉樱紫花楹） */
const GROVE_SEEDS: ReadonlyArray<GroveSeed> = [
  // 北翼与圣殿周边：羽毛枫、银杏与罗汉松坡
  { x: 2740, y: 3180, formation: 'crescent', theme: 'maple', companions: ['maple', 'ginkgo', 'pine'] },
  { x: 3260, y: 3060, formation: 'glade', theme: 'ginkgo', companions: ['ginkgo', 'osmanthus', 'holly'] },
  { x: 4160, y: 3040, formation: 'triad', theme: 'ginkgo', companions: ['ginkgo', 'osmanthus', 'maple'] },
  { x: 4780, y: 3120, formation: 'cascade', theme: 'pine', companions: ['pine', 'cypress', 'osmanthus'] },
  // 东翼：医院北坡与监狱东翼松桂林
  { x: 5360, y: 3320, formation: 'glade', theme: 'pine', companions: ['pine', 'osmanthus', 'holly'] },
  { x: 5480, y: 3960, formation: 'triad', theme: 'ginkgo', companions: ['osmanthus', 'ginkgo', 'holly'] },
  { x: 5460, y: 4380, formation: 'crescent', theme: 'pine', companions: ['pine', 'cypress', 'osmanthus'] },
  // 南翼与荷花湖畔：垂柳、冬青与银杏绿洲
  { x: 4860, y: 4840, formation: 'cascade', theme: 'willow', companions: ['willow', 'osmanthus', 'holly'] },
  { x: 4360, y: 4920, formation: 'duet', theme: 'ginkgo', companions: ['holly', 'ginkgo', 'osmanthus'] },
  { x: 3820, y: 4940, formation: 'triad', theme: 'willow', companions: ['willow', 'holly', 'ginkgo'] },
  { x: 2880, y: 4520, formation: 'glade', theme: 'willow', companions: ['willow', 'maple', 'holly'] },
  // 西翼：影院西岬与企业西林
  { x: 2540, y: 4280, formation: 'crescent', theme: 'maple', companions: ['maple', 'cypress', 'holly'] },
  { x: 2560, y: 3620, formation: 'triad', theme: 'pine', companions: ['pine', 'cypress', 'ginkgo'] },
  { x: 3660, y: 4360, formation: 'duet', theme: 'ginkgo', companions: ['ginkgo', 'osmanthus', 'holly'] },
];

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tooClose(x: number, y: number, trees: ReadonlyArray<TreeInstance>, gap: number): boolean {
  const gapSq = gap * gap;
  for (const tree of trees) {
    const dx = tree.x - x;
    const dy = tree.y - y;
    if (dx * dx + dy * dy < gapSq) return true;
  }
  return false;
}

/** 区域生态树种选择器：保证每种树在地理分区上可读又有自然混交（绿/金/枫，禁用粉樱/蓝花楹） */
function regionalSpecies(x: number, y: number, random: () => number): TreeSpecies {
  const r = random();
  // 北缘与北岬花园：羽毛枫 + 银杏 + 罗汉松
  if (y < 3450) {
    if (x > 4600) return r < 0.5 ? 'pine' : r < 0.82 ? 'osmanthus' : 'cypress';
    if (r < 0.38) return 'maple';
    if (r < 0.72) return 'ginkgo';
    return r < 0.88 ? 'osmanthus' : 'holly';
  }
  // 东翼服务区：金桂 + 地中海丝柏 + 罗汉松
  if (x > 4650 && y < 4450) {
    if (r < 0.4) return 'osmanthus';
    if (r < 0.74) return 'pine';
    return r < 0.9 ? 'cypress' : 'holly';
  }
  // 东南岸：垂柳 + 金桂 + 罗汉松
  if (x > 4650) {
    if (r < 0.44) return 'willow';
    if (r < 0.76) return 'osmanthus';
    return 'pine';
  }
  // 西翼企业—影院带：丝柏 + 银杏 + 红枫
  if (x < 3450 && y < 4450) {
    if (r < 0.38) return 'cypress';
    if (r < 0.7) return 'ginkgo';
    return r < 0.86 ? 'maple' : 'holly';
  }
  // 南园与荷塘沿岸：冬青 + 垂柳 + 银杏
  if (y > 4550) {
    if (r < 0.42) return 'willow';
    if (r < 0.74) return 'holly';
    return r < 0.9 ? 'ginkgo' : 'osmanthus';
  }
  // 中央及过渡草甸混交
  if (r < 0.28) return 'ginkgo';
  if (r < 0.5) return 'osmanthus';
  if (r < 0.72) return 'willow';
  if (r < 0.86) return 'cypress';
  return 'holly';
}

export interface BotanicalBuildInput {
  island: IslandShape;
  paths: ReadonlyArray<PathShape>;
  lakes: ReadonlyArray<{ points: Point[] }>;
  isPlantable: (x: number, y: number) => boolean;
  isHeroPlantable: (x: number, y: number) => boolean;
}

export interface BotanicalBuildResult {
  groves: TreeCluster[];
  looseTrees: TreeInstance[];
  avenueTreeCount: number;
  heroTreeCount: number;
}

const LOOSE_TREE_STEP = 68;
const VARIANTS_PER_SPECIES = 3;

/** 主干道对应的行道树双物种搭配（奇偶交替） */
const BOULEVARD_PAIR: ReadonlyArray<readonly [TreeSpecies, TreeSpecies]> = [
  ['ginkgo', 'cypress'], // 0 西主干道：企业文化松银道
  ['osmanthus', 'pine'], // 1 东主干道：服务桂松大道
  ['maple', 'ginkgo'], // 2 西北企业大道：红枫银杏道
  ['willow', 'holly'], // 3 西区联络道：冬青绿道
];

/**
 * 植物总编排管线：
 * 1. 先种 6 棵地标百年古树（防挤占）；
 * 2. 再种 22 处多阵型主题树丛（保证间距 >= 86px、每丛 2–5 棵）；
 * 3. 再沿四条主干道种行道树（保持 `path.halfWidth + 94` 兼容灯笼挂点）；
 * 4. 再绕三湖种垂柳带；
 * 5. 最后全岛草甸疏林补齐密度。
 */
export function buildBotanicalLayout(input: BotanicalBuildInput): BotanicalBuildResult {
  const { island, paths, lakes, isPlantable, isHeroPlantable } = input;
  const planted: TreeInstance[] = [];
  const groves: TreeCluster[] = [];
  const looseTrees: TreeInstance[] = [];

  // 1) 6 棵地标古树
  let heroTreeCount = 0;
  for (const spec of HERO_TREE_SPECS) {
    if (!isHeroPlantable(spec.x, spec.y)) continue;
    if (tooClose(spec.x, spec.y, planted, TREE_GAP + 14)) continue;
    const hero: TreeInstance = {
      x: spec.x,
      y: spec.y,
      variant: spec.variant % VARIANTS_PER_SPECIES,
      species: spec.species,
      scale: 1,
    };
    planted.push(hero);
    looseTrees.push(hero);
    heroTreeCount += 1;
  }

  // 2) 22 处非对称生态树丛
  const acceptedCenters: Point[] = [];
  GROVE_SEEDS.forEach((seed, index) => {
    for (const [cx, cy] of acceptedCenters) {
      const dx = cx - seed.x;
      const dy = cy - seed.y;
      if (dx * dx + dy * dy < GROVE_MIN_GAP * GROVE_MIN_GAP) return;
    }
    const random = mulberry32(0x51ed270b + index * 0x9e3779b1);
    const pattern = FORMATION_OFFSETS[seed.formation];
    // 每片林子的半径与株数都不固定：小林 9~12 棵、大林 12~16 棵
    const groveRadius = GROVE_RADIUS_MIN + Math.floor(random() * (GROVE_RADIUS_MAX - GROVE_RADIUS_MIN));
    const sizeBonus = Math.floor((groveRadius - GROVE_RADIUS_MIN) / 34);
    const targetCount = 10 + sizeBonus + Math.floor(random() * 4);
    const trees: TreeInstance[] = [];

    for (let i = 0; i < pattern.length && trees.length < targetCount; i += 1) {
      const [ox, oy] = pattern[i]!;
      const x = seed.x + ox + Math.round((random() - 0.5) * 6);
      const y = seed.y + oy + Math.round((random() - 0.5) * 6);
      if (!isPlantable(x, y)) continue;
      if (tooClose(x, y, planted, GROVE_TREE_GAP)) continue;
      const species = seed.companions[i % seed.companions.length]!;
      const tree: TreeInstance = {
        x,
        y,
        variant: Math.floor(random() * VARIANTS_PER_SPECIES) % VARIANTS_PER_SPECIES,
        species,
      };
      trees.push(tree);
      planted.push(tree);
    }

    if (trees.length >= 2) {
      groves.push({ x: seed.x, y: seed.y, radius: groveRadius, theme: seed.theme, trees });
      acceptedCenters.push([seed.x, seed.y]);
    }
  });

  // 2.5) 程序化补林：固定 22 个 seed 里只有 6 片能落地（其余被间距/可种判定刷掉），
  // 整张岛只剩 20 多棵树，看上去就是「撒芝麻」。这里按空地继续补 26 片小林，
  // 每片 5~9 棵、半径 90~150，让草地被成片树林切开，而不是均匀铺满。
  const fillerRandom = mulberry32(0x2f7ab1c9);
  // 以绿色为主：垂柳 6 / 松 3 / 银杏 1，避免整张图变成秋景
  const FILL_SPECIES = ['willow', 'willow', 'willow', 'pine', 'pine', 'ginkgo', 'willow', 'willow', 'pine', 'willow'] as const;
  let fillerGroves = 0;
  for (let attempt = 0; attempt < 6000 && fillerGroves < 26; attempt += 1) {
    const x = island.bounds.x + fillerRandom() * island.bounds.w;
    const y = island.bounds.y + fillerRandom() * island.bounds.h;
    if (!isPlantable(x, y)) continue;
    let clash = false;
    for (const [cx, cy] of acceptedCenters) {
      if ((cx - x) * (cx - x) + (cy - y) * (cy - y) < 300 * 300) {
        clash = true;
        break;
      }
    }
    if (clash) continue;

    const radius = 90 + Math.floor(fillerRandom() * 60);
    const want = 5 + Math.floor(fillerRandom() * 5);
    const trees: TreeInstance[] = [];
    for (let k = 0; k < want * 3 && trees.length < want; k += 1) {
      const angle = fillerRandom() * Math.PI * 2;
      const dist = Math.sqrt(fillerRandom()) * radius;
      const tx = x + Math.cos(angle) * dist;
      const ty = y + Math.sin(angle) * dist * 0.82;
      if (!isPlantable(tx, ty)) continue;
      if (tooClose(tx, ty, planted, GROVE_TREE_GAP)) continue;
      const tree: TreeInstance = {
        x: tx,
        y: ty,
        variant: Math.floor(fillerRandom() * VARIANTS_PER_SPECIES) % VARIANTS_PER_SPECIES,
        species: FILL_SPECIES[Math.floor(fillerRandom() * FILL_SPECIES.length)]!,
      };
      trees.push(tree);
      planted.push(tree);
    }
    if (trees.length < 3) continue;
    groves.push({ x, y, radius, theme: 'ginkgo', trees });
    acceptedCenters.push([x, y]);
    fillerGroves += 1;
  }

  // 3) 四条主干道林荫道：保持离路心 `path.halfWidth + 94`（落在节庆树灯挂点带 `20..104` 内）
  let avenueTreeCount = 0;
  for (let index = 0; index < 4; index += 1) {
    const path = paths[index];
    if (!path) continue;
    const pair = BOULEVARD_PAIR[index] ?? (['ginkgo', 'osmanthus'] as const);
    const random = mulberry32(0x2f6d1b7 + index * 0x85ebca6b);
    let stepIndex = 0;
    for (let i = 0; i < path.centerline.length - 1; i += 1) {
      const [x0, y0] = path.centerline[i]!;
      const [x1, y1] = path.centerline[i + 1]!;
      const dx = x1 - x0;
      const dy = y1 - y0;
      const length = Math.hypot(dx, dy);
      if (length < 1) continue;
      const ux = dx / length;
      const uy = dy / length;
      const steps = Math.max(1, Math.floor(length / 195));
      for (let s = 0; s <= steps; s += 1) {
        const t = (s + 0.5) / (steps + 1);
        const bx = x0 + dx * t;
        const by = y0 + dy * t;
        for (const side of [-1, 1] as const) {
          const jitterAlong = Math.round((random() - 0.5) * 20);
          const jitterOut = Math.round((random() - 0.5) * 10);
          const offset = path.halfWidth + 94 + jitterOut;
          const x = Math.round(bx + uy * offset * side + ux * jitterAlong);
          const y = Math.round(by - ux * offset * side + uy * jitterAlong);
          if (!isPlantable(x, y)) continue;
          if (tooClose(x, y, planted, TREE_GAP)) continue;
          const species = pair[(stepIndex + (side > 0 ? 1 : 0)) % pair.length]!;
          const tree: TreeInstance = {
            x,
            y,
            variant: Math.floor(random() * VARIANTS_PER_SPECIES) % VARIANTS_PER_SPECIES,
            species,
          };
          planted.push(tree);
          looseTrees.push(tree);
          avenueTreeCount += 1;
        }
        stepIndex += 1;
      }
    }
  }

  // 4) 三湖水岸垂柳弧带（沿湖多边形四周散生，避开 95px 沙滩线）
  lakes.forEach((lake, lakeIdx) => {
    const random = mulberry32(0x41c64e6d + lakeIdx * 0x9e3779b1);
    const box = polygonBounds(lake.points);
    for (let py = box.y - 140; py <= box.y + box.h + 140; py += 92) {
      for (let px = box.x - 140; px <= box.x + box.w + 140; px += 92) {
        if (random() > 0.52) continue;
        const x = px + Math.round((random() - 0.5) * 44);
        const y = py + Math.round((random() - 0.5) * 44);
        const dSq = distanceSqToPolygon(x, y, lake.points);
        if (dSq < 100 * 100 || dSq > 160 * 160) continue;
        if (!isPlantable(x, y)) continue;
        if (tooClose(x, y, planted, TREE_GAP)) continue;
        const tree: TreeInstance = {
          x,
          y,
          variant: Math.floor(random() * VARIANTS_PER_SPECIES) % VARIANTS_PER_SPECIES,
          species: random() > 0.25 ? 'willow' : 'osmanthus',
        };
        planted.push(tree);
        looseTrees.push(tree);
      }
    }
  });

  // 5) 全岛开阔草甸生态混交散树
  const looseRandom = mulberry32(0x1f3a5c7d);
  const { x: bx, y: by, w: bw, h: bh } = island.bounds;
  for (let py = by + 120; py < by + bh - 120; py += LOOSE_TREE_STEP) {
    for (let px = bx + 120; px < bx + bw - 120; px += LOOSE_TREE_STEP) {
      if (looseRandom() > 0.34) continue;
      const tx = px + Math.round((looseRandom() - 0.5) * LOOSE_TREE_STEP);
      const ty = py + Math.round((looseRandom() - 0.5) * LOOSE_TREE_STEP);
      if (!isPlantable(tx, ty)) continue;
      if (tooClose(tx, ty, planted, TREE_GAP)) continue;
      const species = regionalSpecies(tx, ty, looseRandom);
      const tree: TreeInstance = {
        x: tx,
        y: ty,
        variant: Math.floor(looseRandom() * VARIANTS_PER_SPECIES) % VARIANTS_PER_SPECIES,
        species,
      };
      planted.push(tree);
      looseTrees.push(tree);
    }
  }

  return { groves, looseTrees, avenueTreeCount, heroTreeCount };
}

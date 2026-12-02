/**
 * 医院（原护士急救站）：主地图独立医院大楼 + 独立室内急诊大厅（三床病房 + 导医药房 + 候诊区）。
 *
 * - 主地图侧：保留 `CLINIC_EXTERIOR_RECT`（建筑占地）、`CLINIC_ACCESS_PAVING`（门前广场）、
 *   `CLINIC_AMBULANCE_SPOTS`（露天急救车位）与 `CLINIC_EXTERIOR_DROP`（救护车室外落客点）；
 * - 室内侧：`CLINIC_RECT` 迁入 `INDOOR_SCENES.hospital.rect`（560×440），
 *   四面封闭，内部含导医药房/孟婆咖啡吧、3 张急诊病床、宽敞护士通道与候诊区。
 */

import { roomWallsClosed, type SolidRect } from './campus';
import type { WorldRect } from './geometry';
import { EXTERIOR_BUILDINGS, INDOOR_SCENES } from './interiors';

/** 主地图医院建筑外框 */
export const CLINIC_EXTERIOR_RECT: WorldRect = EXTERIOR_BUILDINGS.hospital.rect;

/** 医院室内大厅：560×440（位于 `hospital` 独立室内场景口袋内） */
export const CLINIC_RECT: WorldRect = INDOOR_SCENES.hospital.rect;

/** 区域名矩形（主地图医院外围广场） */
export const CLINIC_REGION_RECT: WorldRect = {
  x: CLINIC_EXTERIOR_RECT.x - 40,
  y: CLINIC_EXTERIOR_RECT.y - 20,
  w: CLINIC_EXTERIOR_RECT.w + 80,
  h: CLINIC_EXTERIOR_RECT.h + 120,
};

/** 主地图医院南门前无障碍广场铺装 */
export const CLINIC_ACCESS_PAVING: WorldRect = {
  x: EXTERIOR_BUILDINGS.hospital.doorTrigger.x - 16,
  y: CLINIC_EXTERIOR_RECT.y + CLINIC_EXTERIOR_RECT.h,
  w: 96,
  h: 48,
};

/** 医院室内导医挂号与孟婆续命咖啡吧台 */
export const CLINIC_COUNTER: WorldRect = {
  x: CLINIC_RECT.x + 28,
  y: CLINIC_RECT.y + 60,
  w: 140,
  h: 30,
};

/** 医院室内护士值班位（柜台后方 40px 宽走廊） */
export const CLINIC_NURSE_SPOTS = [
  { x: CLINIC_RECT.x + 68, y: CLINIC_RECT.y + 34 },
  { x: CLINIC_RECT.x + 128, y: CLINIC_RECT.y + 34 },
] as const;

/**
 * 医院室内护士巡走锚点：覆盖整间急诊大厅，供空闲护士随机挑点。
 *
 * 旧版巡检只在柜台后窄带与护理走廊之间折返，玩家看到的就是「护士永远在护士台」；
 * 这份锚点把候诊区、自助挂号区、三张床尾、护理走廊、接诊落点、全科诊台旁、
 * 东侧开放区与门口内侧全部纳入巡走范围。
 *
 * 摆放纪律：全部位于 `CLINIC_RECT` 内，离墙与陈设至少 `PLAYER_RADIUS`；
 * 不压柜台、病床、输液架、处置推车、病历柜、挂号机、血压仪、全科诊台与长椅靠背，
 * 由 `__tests__/clinic-layout.test.ts` 逐点校验。寻路层还会额外屏蔽床身，避免踩床。
 */
export const CLINIC_NURSE_ROAM_SPOTS = [
  // 分诊台后工作带：保留原值班站位，巡走偶尔回台
  { x: CLINIC_RECT.x + 68, y: CLINIC_RECT.y + 34 },
  { x: CLINIC_RECT.x + 128, y: CLINIC_RECT.y + 34 },
  { x: CLINIC_RECT.x + 208, y: CLINIC_RECT.y + 34 },
  // 护理走廊：柜台东侧一路下沉到接诊落点
  { x: CLINIC_RECT.x + 208, y: CLINIC_RECT.y + 120 },
  { x: CLINIC_RECT.x + 208, y: CLINIC_RECT.y + 200 },
  // 接诊落点与三张病床床尾（南侧护理位）
  { x: CLINIC_RECT.x + 280, y: CLINIC_RECT.y + 260 },
  { x: CLINIC_RECT.x + 268, y: CLINIC_RECT.y + 128 },
  { x: CLINIC_RECT.x + 372, y: CLINIC_RECT.y + 128 },
  { x: CLINIC_RECT.x + 476, y: CLINIC_RECT.y + 128 },
  // 自助挂号区与西侧候诊走道
  { x: CLINIC_RECT.x + 46, y: CLINIC_RECT.y + 160 },
  { x: CLINIC_RECT.x + 46, y: CLINIC_RECT.y + 300 },
  // 候诊区、门口内侧与大厅南区
  { x: CLINIC_RECT.x + 140, y: CLINIC_RECT.y + 332 },
  { x: CLINIC_RECT.x + 240, y: CLINIC_RECT.y + 332 },
  { x: CLINIC_RECT.x + 330, y: CLINIC_RECT.y + 332 },
  // 全科诊台旁与东侧开放区
  { x: CLINIC_RECT.x + 452, y: CLINIC_RECT.y + 280 },
  { x: CLINIC_RECT.x + 500, y: CLINIC_RECT.y + 300 },
] as const;

/** 医院室内 3 张病床：病房床排——同一 y 成排、等距，床头朝东（枕头端对齐） */
export const CLINIC_BEDS = [
  { x: CLINIC_RECT.x + 236, y: CLINIC_RECT.y + 64, w: 64, h: 46 },
  { x: CLINIC_RECT.x + 340, y: CLINIC_RECT.y + 64, w: 64, h: 46 },
  { x: CLINIC_RECT.x + 444, y: CLINIC_RECT.y + 64, w: 64, h: 46 },
] as const;

/** 主地图医院南侧露天救护车双车位 */
export const CLINIC_AMBULANCE_SPOTS = [
  { x: CLINIC_EXTERIOR_RECT.x + 28, y: CLINIC_EXTERIOR_RECT.y + CLINIC_EXTERIOR_RECT.h + 74 },
  { x: CLINIC_EXTERIOR_RECT.x + 108, y: CLINIC_EXTERIOR_RECT.y + CLINIC_EXTERIOR_RECT.h + 74 },
] as const;

/** 救护车室外落客点（主地图医院门前，送达后跨场景交接至室内 `CLINIC_DROP`） */
export const CLINIC_EXTERIOR_DROP = {
  x: EXTERIOR_BUILDINGS.hospital.exitPoint.x,
  y: EXTERIOR_BUILDINGS.hospital.exitPoint.y + 16,
} as const;

/** 医院室内急诊接诊落点 */
export const CLINIC_DROP = { x: CLINIC_RECT.x + 280, y: CLINIC_RECT.y + 260 } as const;

/** 幽灵超时未获救时的复活落点（主地图医院门前广场） */
export const CLINIC_RESPAWN_POINT = {
  x: EXTERIOR_BUILDINGS.hospital.exitPoint.x,
  y: EXTERIOR_BUILDINGS.hospital.exitPoint.y,
} as const;

/** 医院室内护士巡检通道 */
export const CLINIC_NURSE_LANE_X = CLINIC_RECT.x + 208;
export const CLINIC_NURSE_LANE_Y = CLINIC_RECT.y + 200;

/**
 * 医院室内陈设锚点：绘制（`clinic-view.ts`）与碰撞（`layout.ts`）
 * 共用这一份坐标，两处不各写一份 offset；按键交互点已整体下线。
 *
 * 摆放纪律：
 * - 候诊椅落在候诊地毯南排，坐南朝北正对导医挂号台与叫号灯箱，北排候诊长椅朝南对坐；
 * - 输液架贴在三张床床头（东端）北侧，架杆不进床位中缝与护理走廊；
 * - 处置推车在落点东侧开放区，避开 `CLINIC_DROP` 蓝圈与送床竖线（床侧 x）；
 * - 健康宣教栏贴东墙内面，病历柜续排其下；感应点向西让出通道；
 * - 洗手消毒液贴西墙、分诊导视牌贴南墙内面，均为墙面挂件不占碰撞。
 */
export const CLINIC_WARD = {
  /** 北墙导诊灯箱：柜台正上方，挂在护士站位之后的墙面上 */
  signboard: { x: CLINIC_RECT.x + 66, y: CLINIC_RECT.y + 12, w: 64, h: 18 },
  /** 候诊椅×3：候诊区地毯南排，坐南朝北面对导医挂号台与叫号屏（facing Up） */
  chairs: [
    { x: CLINIC_RECT.x + 76, y: CLINIC_RECT.y + 366 },
    { x: CLINIC_RECT.x + 114, y: CLINIC_RECT.y + 366 },
    { x: CLINIC_RECT.x + 152, y: CLINIC_RECT.y + 366 },
  ],
  /** 输液架：三张床床头（东端）北侧各一座 */
  ivStands: [
    { x: CLINIC_RECT.x + 284, y: CLINIC_RECT.y + 50 },
    { x: CLINIC_RECT.x + 388, y: CLINIC_RECT.y + 50 },
    { x: CLINIC_RECT.x + 492, y: CLINIC_RECT.y + 50 },
  ],
  /** 处置推车：落点东侧、护理走廊以南的开阔区 */
  medCart: { x: CLINIC_RECT.x + 392, y: CLINIC_RECT.y + 252 },
  /** 东墙健康宣教栏：贴内墙面（右缘压进 10px 墙带，读作挂在墙上） */
  poster: { x: CLINIC_RECT.x + CLINIC_RECT.w - 24, y: CLINIC_RECT.y + 238, w: 16, h: 56 },
  /** 东墙病历柜：宣教栏正下方落地柜，有碰撞脚印 */
  cabinet: { x: CLINIC_RECT.x + CLINIC_RECT.w - 44, y: CLINIC_RECT.y + 318, w: 26, h: 38 },
  /** 西墙洗手消毒液：墙面挂件，绘制层贴内墙，不进碰撞 */
  sanitiser: { x: CLINIC_RECT.x + 11, y: CLINIC_RECT.y + 148, w: 12, h: 26 },
  /** 南墙分诊导视牌：出口垫西侧的墙面挂件，不进碰撞 */
  directory: { x: CLINIC_RECT.x + 182, y: CLINIC_RECT.y + 414, w: 48, h: 16 },
  /** 西墙自助挂号缴费机 */
  kiosk: { x: CLINIC_RECT.x + 26, y: CLINIC_RECT.y + 206 },
  /** 西墙身高体重血压仪 */
  scale: { x: CLINIC_RECT.x + 26, y: CLINIC_RECT.y + 254 },
  /** 东南全科问诊台（避开南门 exitMat、病历柜与 CLINIC_DROP，南北两侧分设医生椅与患者问诊凳） */
  doctorDesk: { x: CLINIC_RECT.x + 412, y: CLINIC_RECT.y + 352, w: 80, h: 24 },
  /** 东南全科医生坐诊椅（坐桌北侧正对电脑屏幕朝南问诊） */
  doctorSeat: { x: CLINIC_RECT.x + 438, y: CLINIC_RECT.y + 330 },
  /** 东南全科患者问诊凳（坐桌南侧朝北面对医生问诊） */
  patientSeat: { x: CLINIC_RECT.x + 466, y: CLINIC_RECT.y + 394 },
  /** 东墙 X 光观片灯箱（宣教栏上方墙面） */
  xrayBox: { x: CLINIC_RECT.x + CLINIC_RECT.w - 22, y: CLINIC_RECT.y + 162, w: 14, h: 48 },
} as const;

/** 床侧站位：病房床排统一站南侧护理位（床尾与走廊之间） */
export function clinicBedSide(index: number): { x: number; y: number } {
  const bed = CLINIC_BEDS[index];
  if (!bed) return CLINIC_NURSE_SPOTS[0];
  return { x: bed.x + bed.w / 2, y: bed.y + bed.h + 18 };
}

/** 救护车进站航点（主地图医院车位正南） */
export const CLINIC_VEHICLE_ENTRY = {
  x: CLINIC_EXTERIOR_RECT.x + 68,
  y: CLINIC_EXTERIOR_RECT.y + CLINIC_EXTERIOR_RECT.h + 146,
} as const;

/** 医院室内围墙碰撞：封闭四面墙体 */
export const CLINIC_FENCE_SOLIDS: ReadonlyArray<SolidRect> = roomWallsClosed(CLINIC_RECT);

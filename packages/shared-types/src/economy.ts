/**
 * 牛马钱包与每日任务共享契约。
 *
 * 服务端是资产与任务进度的唯一权威，客户端只做镜像展示与发请求。
 * 纯数据 + 纯函数，严禁引入 Pixi、React、DOM 或 Node API。
 */

import { POSE, type Pose } from './constants';
import { CHURCH_RECT } from './world/church';
import type { NavTargetId } from './world/districts';
import { rectContains } from './world/geometry';
import { isChurchPewSeat, isWorkDeskSeat } from './world/layout';
import { inNightclubInterior } from './world/nightclub';

export const CURRENCY_NAME = '牛马币';
export const MAX_WALLET_BALANCE = 999_999_999;
export const WALLET_MAX_LEDGER = 30;
/** 单包编码预算，远低于 MAX_PACKET_BYTES (2048) */
export const WALLET_PACKET_BUDGET = 1900;
/** 客户端主动拉取钱包的节流窗口（服务端同步按连接限频） */
export const WALLET_SYNC_INTERVAL_MS = 500;
/** 领奖请求按连接的最小间隔 */
export const QUEST_CLAIM_INTERVAL_MS = 300;
export const ALL_CLEAR_BONUS_ID = 'all-clear';
export const ALL_CLEAR_BONUS_COINS = 80;
/** 领奖目标特殊编码：5 = 全勤满贯奖；0xff = 一键领取全部 */
export const QUEST_CLAIM_TARGET_BONUS = 5;
export const QUEST_CLAIM_TARGET_ALL = 0xff;
export const ACTIVE_QUEST_NONE = 0xff;

export const WALLET_TX_KIND = {
  DailyQuest: 0,
  DailyBonus: 1,
  Spend: 2,
  Grant: 3,
} as const;
export type WalletTxKind = (typeof WALLET_TX_KIND)[keyof typeof WALLET_TX_KIND];

export const QUEST_CLAIM_STATUS = {
  Ok: 0,
  AlreadyClaimed: 1,
  NotReady: 2,
  InvalidTarget: 3,
  NoAccount: 4,
  Cooldown: 5,
} as const;
export type QuestClaimStatus = (typeof QUEST_CLAIM_STATUS)[keyof typeof QUEST_CLAIM_STATUS];

export type DailyQuestId =
  | 'workdesk'
  | 'church-pray'
  | 'park-attendance'
  | 'lie-flat'
  | 'nightclub-vibe';
export type SpatialQuestId = Exclude<DailyQuestId, 'park-attendance'>;

export interface DailyQuestDef {
  readonly code: number;
  readonly id: DailyQuestId;
  readonly title: string;
  readonly description: string;
  readonly liveLabel: string;
  readonly targetMs: number;
  readonly rewardCoins: number;
  readonly navTarget: NavTargetId | 'plaza' | null;
  readonly navLabel?: string;
}

const MIN = 60_000;

export const DAILY_QUEST_DEFS: ReadonlyArray<DailyQuestDef> = [
  {
    code: 0,
    id: 'workdesk',
    title: '工位专注搬砖',
    description: '前往企业大楼工作区，在工位上坐下上班满 5 分钟',
    liveLabel: '上班中',
    targetMs: 5 * MIN,
    rewardCoins: 50,
    navTarget: 'workroom',
    navLabel: '去工位',
  },
  {
    code: 1,
    id: 'church-pray',
    title: '教堂虔诚祷告',
    description: '前往教堂，在长椅或圣殿里静心祷告满 3 分钟',
    liveLabel: '祷告中',
    targetMs: 3 * MIN,
    rewardCoins: 40,
    navTarget: 'church',
    navLabel: '去教堂',
  },
  {
    code: 2,
    id: 'park-attendance',
    title: '园区出勤打卡',
    description: '今日在园区累计在线出勤满 15 分钟',
    liveLabel: '出勤中',
    targetMs: 15 * MIN,
    rewardCoins: 60,
    navTarget: null,
  },
  {
    code: 3,
    id: 'lie-flat',
    title: '带薪躺平摸鱼',
    description: '在长椅、沙发上坐下或原地躺平休息满 2 分钟',
    liveLabel: '摸鱼中',
    targetMs: 2 * MIN,
    rewardCoins: 30,
    navTarget: 'plaza',
    navLabel: '去广场',
  },
  {
    code: 4,
    id: 'nightclub-vibe',
    title: '夜店蹦迪解压',
    description: '前往夜店舞厅，蹦迪或小憩满 2 分钟',
    liveLabel: '蹦迪中',
    targetMs: 2 * MIN,
    rewardCoins: 40,
    navTarget: 'nightclub',
    navLabel: '去夜店',
  },
];

const DEF_BY_ID = new Map<DailyQuestId, DailyQuestDef>(DAILY_QUEST_DEFS.map((d) => [d.id, d]));

export function questDef(id: DailyQuestId): DailyQuestDef {
  return DEF_BY_ID.get(id)!;
}

export function questCodeOf(id: DailyQuestId): number {
  return DEF_BY_ID.get(id)?.code ?? ACTIVE_QUEST_NONE;
}

export function questIdByCode(code: number): DailyQuestId | undefined {
  return DAILY_QUEST_DEFS[code]?.id;
}

export interface QuestActivitySample {
  inWorld: boolean;
  x: number;
  y: number;
  pose: Pose;
  seated: boolean;
  seatId: number;
  dancing: boolean;
}

/** 判定当前实体正在推进哪一项空间类每日任务（零对象分配，双端共用） */
export function evaluateActiveSpatialQuest(s: QuestActivitySample): SpatialQuestId | null {
  if (!s.inWorld || !Number.isFinite(s.x) || !Number.isFinite(s.y)) return null;
  if (s.seated && isWorkDeskSeat(s.seatId)) return 'workdesk';
  const pewSeat = s.seated && isChurchPewSeat(s.seatId);
  if (rectContains(CHURCH_RECT, s.x, s.y) && (pewSeat || s.pose !== POSE.Walk)) return 'church-pray';
  if (inNightclubInterior(s.x, s.y) && (s.dancing || s.seated || s.pose !== POSE.Walk)) {
    return 'nightclub-vibe';
  }
  if (s.pose === POSE.Lie || (s.seated && !pewSeat && !inNightclubInterior(s.x, s.y))) {
    return 'lie-flat';
  }
  return null;
}

export function formatQuestProgress(progressMs: number, targetMs: number): string {
  const format = (ms: number) => {
    const s = Math.max(0, Math.floor((Number.isFinite(ms) ? ms : 0) / 1000));
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  };
  return `${format(Math.min(progressMs, targetMs))} / ${format(targetMs)}`;
}

export function isQuestClaimed(claimedMask: number, code: number): boolean {
  if (!Number.isInteger(code) || code < 0 || code >= DAILY_QUEST_DEFS.length) return false;
  return (claimedMask & (1 << code)) !== 0;
}

export function isBonusClaimed(claimedMask: number): boolean {
  return (claimedMask & (1 << QUEST_CLAIM_TARGET_BONUS)) !== 0;
}

export interface WalletLedgerWire {
  kind: number;
  amount: number;
  ageSec: number;
  title: string;
}

export interface WalletStatePacket {
  dayKey: string;
  balance: number;
  totalEarned: number;
  todayEarned: number;
  progressSec: number[];
  claimedMask: number;
  activeQuestCode: number;
  ledger: WalletLedgerWire[];
}

export interface QuestClaimResultPacket {
  status: number;
  target: number;
  coins: number;
}

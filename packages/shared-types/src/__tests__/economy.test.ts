import { describe, expect, it } from 'vitest';
import {
  ACTIVE_QUEST_NONE,
  CHURCH_RECT,
  DAILY_QUEST_DEFS,
  MAX_PACKET_BYTES,
  NIGHTCLUB_RECT,
  POSE,
  QUEST_CLAIM_STATUS,
  QUEST_CLAIM_TARGET_ALL,
  QUEST_CLAIM_TARGET_BONUS,
  WALLET_MAX_LEDGER,
  WALLET_PACKET_BUDGET,
  WALLET_TX_KIND,
  WORK_DESK_SEAT_IDS,
  WORLD_LAYOUT,
  evaluateActiveSpatialQuest,
  isChurchPewSeat,
} from '../index';
import {
  decodeQuestClaim,
  decodeQuestClaimResult,
  decodeWalletState,
  encodeQuestClaim,
  encodeQuestClaimResult,
  encodeWalletState,
  encodeWalletSyncRequest,
} from '../protocol';
import { OpCode } from '../types';

describe('经济契约与二进制协议', () => {
  it('同步与领奖上行包编码解码', () => {
    const sync = encodeWalletSyncRequest();
    expect(sync).toEqual(Uint8Array.of(OpCode.C2S_WALLET_SYNC));

    const claim = encodeQuestClaim(QUEST_CLAIM_TARGET_BONUS);
    expect(claim.byteLength).toBe(2);
    expect(decodeQuestClaim(claim)).toEqual({ target: QUEST_CLAIM_TARGET_BONUS });
    expect(decodeQuestClaim(Uint8Array.of(OpCode.C2S_QUEST_CLAIM))).toBeUndefined();

    const claimAll = encodeQuestClaim(QUEST_CLAIM_TARGET_ALL);
    expect(decodeQuestClaim(claimAll)).toEqual({ target: QUEST_CLAIM_TARGET_ALL });
  });

  it('领奖结果回执定长 5 字节往返', () => {
    const packet = {
      status: QUEST_CLAIM_STATUS.Ok,
      target: 0,
      coins: 300,
    };
    const encoded = encodeQuestClaimResult(packet);
    expect(encoded.byteLength).toBe(5);
    expect(decodeQuestClaimResult(encoded)).toEqual(packet);
    expect(decodeQuestClaimResult(Uint8Array.of(OpCode.S2C_QUEST_CLAIM_RESULT, 0))).toBeUndefined();
  });

  it('钱包与任务快照编解码往返（含正负流水）', () => {
    const source = {
      dayKey: '2026-12-01',
      balance: 260,
      totalEarned: 300,
      todayEarned: 300,
      progressSec: [300, 180, 900, 120, 45],
      claimedMask: 0b001011,
      activeQuestCode: 4,
      ledger: [
        { kind: WALLET_TX_KIND.Spend, amount: -40, ageSec: 12, title: '买冰美式' },
        { kind: WALLET_TX_KIND.DailyBonus, amount: 80, ageSec: 60, title: '今日全勤满贯奖励' },
        { kind: WALLET_TX_KIND.DailyQuest, amount: 50, ageSec: 120, title: '工位专注搬砖' },
      ],
    };
    const bytes = encodeWalletState(source);
    expect(bytes.byteLength).toBeLessThan(MAX_PACKET_BYTES);
    expect(decodeWalletState(bytes)).toEqual(source);
    expect(decodeWalletState(Uint8Array.of(OpCode.S2C_WALLET_STATE, 1))).toBeUndefined();
  });

  it('流水条数超过单包预算时自动截断且不超过包长上限', () => {
    const ledger = Array.from({ length: WALLET_MAX_LEDGER }, (_, i) => ({
      kind: WALLET_TX_KIND.DailyQuest,
      amount: 50,
      ageSec: i * 10,
      title: `超长中文标题测试条目编号_${String(i).padStart(2, '0')}_牛马园区每日任务奖励`,
    }));
    const bytes = encodeWalletState({
      dayKey: '2026-12-01',
      balance: 1500,
      totalEarned: 1500,
      todayEarned: 1500,
      progressSec: DAILY_QUEST_DEFS.map(() => 100),
      claimedMask: 0,
      activeQuestCode: ACTIVE_QUEST_NONE,
      ledger,
    });
    expect(bytes.byteLength).toBeLessThanOrEqual(WALLET_PACKET_BUDGET);
    const decoded = decodeWalletState(bytes);
    expect(decoded).toBeDefined();
    expect(decoded!.ledger.length).toBeLessThan(WALLET_MAX_LEDGER);
    expect(decoded!.ledger.length).toBeGreaterThan(0);
  });

  it('空间任务判定覆盖全部场所与姿态', () => {
    const pewSeat = WORLD_LAYOUT.seats.find((s) => isChurchPewSeat(s.id))!;
    const plazaSeat = WORLD_LAYOUT.seats.find(
      (s) => !isChurchPewSeat(s.id) && s.kind === 'bench',
    )!;

    expect(
      evaluateActiveSpatialQuest({
        inWorld: false,
        x: 4096,
        y: 4096,
        pose: POSE.Lie,
        seated: false,
        seatId: 0,
        dancing: false,
      }),
    ).toBeNull();

    // 工位入座 -> workdesk
    expect(
      evaluateActiveSpatialQuest({
        inWorld: true,
        x: 700,
        y: 700,
        pose: POSE.Sit,
        seated: true,
        seatId: WORK_DESK_SEAT_IDS[0]!,
        dancing: false,
      }),
    ).toBe('workdesk');

    // 教堂内：坐长椅或站定 -> church-pray；走动不计
    expect(
      evaluateActiveSpatialQuest({
        inWorld: true,
        x: pewSeat.x,
        y: pewSeat.y,
        pose: POSE.Sit,
        seated: true,
        seatId: pewSeat.id,
        dancing: false,
      }),
    ).toBe('church-pray');
    expect(
      evaluateActiveSpatialQuest({
        inWorld: true,
        x: CHURCH_RECT.x + 480,
        y: CHURCH_RECT.y + 200,
        pose: POSE.Idle,
        seated: false,
        seatId: 0,
        dancing: false,
      }),
    ).toBe('church-pray');
    expect(
      evaluateActiveSpatialQuest({
        inWorld: true,
        x: CHURCH_RECT.x + 480,
        y: CHURCH_RECT.y + 200,
        pose: POSE.Walk,
        seated: false,
        seatId: 0,
        dancing: false,
      }),
    ).toBeNull();

    // 夜店：蹦迪或静立 -> nightclub-vibe；走动不计
    expect(
      evaluateActiveSpatialQuest({
        inWorld: true,
        x: NIGHTCLUB_RECT.x + 480,
        y: NIGHTCLUB_RECT.y + 300,
        pose: POSE.Idle,
        seated: false,
        seatId: 0,
        dancing: true,
      }),
    ).toBe('nightclub-vibe');
    expect(
      evaluateActiveSpatialQuest({
        inWorld: true,
        x: NIGHTCLUB_RECT.x + 480,
        y: NIGHTCLUB_RECT.y + 300,
        pose: POSE.Walk,
        seated: false,
        seatId: 0,
        dancing: false,
      }),
    ).toBeNull();

    // 广场长椅或原地躺平 -> lie-flat
    expect(
      evaluateActiveSpatialQuest({
        inWorld: true,
        x: plazaSeat.x,
        y: plazaSeat.y,
        pose: POSE.Sit,
        seated: true,
        seatId: plazaSeat.id,
        dancing: false,
      }),
    ).toBe('lie-flat');
    expect(
      evaluateActiveSpatialQuest({
        inWorld: true,
        x: 4096,
        y: 4096,
        pose: POSE.Lie,
        seated: false,
        seatId: 0,
        dancing: false,
      }),
    ).toBe('lie-flat');
  });
});

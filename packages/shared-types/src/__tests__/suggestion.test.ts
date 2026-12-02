import { describe, expect, it } from 'vitest';
import {
  SUGGESTION_LIST_FLAG,
  SUGGESTION_MAX_PAGE,
  SUGGESTION_PAGE_SIZE,
  SUGGESTION_REJECT,
  SUGGESTION_REJECT_BYTES,
  SUGGESTION_STATUS,
  SUGGESTION_TEXT_MAX_CHARS,
  normalizeSuggestionStatus,
  suggestionCharCount,
  suggestionStatusLabel,
  truncateSuggestionText,
  type SuggestionEntryWire,
} from '../suggestion';
import {
  decodeSuggestionList,
  decodeSuggestionListRequest,
  decodeSuggestionPost,
  decodeSuggestionPosted,
  decodeSuggestionRejected,
  encodeSuggestionListInto,
  encodeSuggestionListRequest,
  encodeSuggestionPost,
  encodeSuggestionPosted,
  encodeSuggestionRejected,
  ByteWriter,
} from '../protocol';
import { OpCode } from '../types';

function entry(overrides: Partial<SuggestionEntryWire> = {}): SuggestionEntryWire {
  return {
    id: 7,
    ageSec: 90,
    status: SUGGESTION_STATUS.Pending,
    nick: '摸鱼牛马',
    text: '广场能不能多加两把长椅',
    reply: '',
    ...overrides,
  };
}

describe('留言建议板 · 共享契约', () => {
  it('状态只有待查看与已解决，文案来自同一事实源', () => {
    expect(suggestionStatusLabel(SUGGESTION_STATUS.Pending)).toBe('待查看');
    expect(suggestionStatusLabel(SUGGESTION_STATUS.Resolved)).toBe('已解决');
    // 未知枚举按待查看处理：不能把已解决的条目说成待办
    expect(normalizeSuggestionStatus(9)).toBe(SUGGESTION_STATUS.Pending);
    expect(normalizeSuggestionStatus(-1)).toBe(SUGGESTION_STATUS.Pending);
  });

  it('正文规范化：折叠空白、按码点截断、空正文返回空串', () => {
    expect(truncateSuggestionText('  加  两把\n长椅  ')).toBe('加 两把 长椅');
    expect(truncateSuggestionText('')).toBe('');
    expect(truncateSuggestionText('   ')).toBe('');
    const long = '牛'.repeat(SUGGESTION_TEXT_MAX_CHARS + 20);
    expect(suggestionCharCount(truncateSuggestionText(long))).toBe(SUGGESTION_TEXT_MAX_CHARS);
    // emoji 按码点计一个，不会被拆成半个代理对
    const emoji = '🐮'.repeat(SUGGESTION_TEXT_MAX_CHARS + 5);
    const cut = truncateSuggestionText(emoji);
    expect(suggestionCharCount(cut)).toBe(SUGGESTION_TEXT_MAX_CHARS);
    expect(cut.endsWith('🐮')).toBe(true);
  });

  it('列表往返：计数、状态、昵称、正文与回复都原样解出', () => {
    const writer = new ByteWriter(64);
    encodeSuggestionListInto(writer, {
      flags: SUGGESTION_LIST_FLAG.HasMore,
      total: 42,
      pending: 13,
      entries: [
        entry({ id: 9, status: SUGGESTION_STATUS.Resolved, reply: '已经加上了，下周到位' }),
        entry({ id: 8, ageSec: 3600, nick: '熬夜马', text: '夜里路灯太暗' }),
      ],
    });
    const packet = writer.finish();
    expect(packet[0]).toBe(OpCode.S2C_SUGGESTION_LIST);
    const decoded = decodeSuggestionList(packet);
    expect(decoded).toBeDefined();
    expect(decoded!.flags).toBe(SUGGESTION_LIST_FLAG.HasMore);
    expect(decoded!.total).toBe(42);
    expect(decoded!.pending).toBe(13);
    expect(decoded!.entries).toHaveLength(2);
    expect(decoded!.entries[0]).toEqual({
      id: 9,
      ageSec: 90,
      status: SUGGESTION_STATUS.Resolved,
      nick: '摸鱼牛马',
      text: '广场能不能多加两把长椅',
      reply: '已经加上了，下周到位',
    });
    expect(decoded!.entries[1]!.ageSec).toBe(3600);
  });

  it('列表超预算时截断并自动置 HasMore，第一条永远写进去', () => {
    const entries: SuggestionEntryWire[] = [];
    for (let i = 0; i < SUGGESTION_PAGE_SIZE; i += 1) {
      entries.push(
        entry({
          id: i + 1,
          text: '牛'.repeat(SUGGESTION_TEXT_MAX_CHARS),
          reply: '牛'.repeat(SUGGESTION_TEXT_MAX_CHARS),
        }),
      );
    }
    const writer = new ByteWriter(64);
    encodeSuggestionListInto(writer, { flags: 0, total: 200, pending: 200, entries });
    const decoded = decodeSuggestionList(writer.finish());
    expect(decoded).toBeDefined();
    expect(decoded!.entries.length).toBeGreaterThan(0);
    expect(decoded!.entries.length).toBeLessThan(entries.length);
    expect(decoded!.flags & SUGGESTION_LIST_FLAG.HasMore).toBeTruthy();
  });

  it('列表拒绝截断包与错误 opcode', () => {
    const writer = new ByteWriter(64);
    encodeSuggestionListInto(writer, {
      flags: 0,
      total: 1,
      pending: 1,
      entries: [entry()],
    });
    const packet = writer.finish();
    expect(decodeSuggestionList(packet.subarray(0, packet.byteLength - 1))).toBeUndefined();
    expect(decodeSuggestionList(packet.subarray(0, 3))).toBeUndefined();
    const wrong = packet.slice();
    wrong[0] = OpCode.S2C_SUGGESTION_POSTED;
    expect(decodeSuggestionList(wrong)).toBeUndefined();
  });

  it('上行提交往返：超长正文按上限截断，长度字段越界返回 undefined', () => {
    const packet = encodeSuggestionPost('  加  一排  共享单车  ');
    expect(packet[0]).toBe(OpCode.C2S_SUGGESTION_POST);
    expect(decodeSuggestionPost(packet)).toEqual({ text: '加 一排 共享单车' });

    const long = encodeSuggestionPost('牛'.repeat(SUGGESTION_TEXT_MAX_CHARS + 50));
    const decoded = decodeSuggestionPost(long);
    expect(decoded).toBeDefined();
    expect(suggestionCharCount(decoded!.text)).toBe(SUGGESTION_TEXT_MAX_CHARS);

    // 声明长度比实际长：越界读，必须拒绝
    expect(
      decodeSuggestionPost(Uint8Array.of(OpCode.C2S_SUGGESTION_POST, 8, 0, 0x41)),
    ).toBeUndefined();
    expect(decodeSuggestionPost(Uint8Array.of(OpCode.C2S_SUGGESTION_POST))).toBeUndefined();
  });

  it('列表请求是 4 字节定长，页长被钳到 1..MAX_PAGE', () => {
    const packet = encodeSuggestionListRequest({ beforeId: 12, limit: 99 });
    expect(packet.byteLength).toBe(4);
    expect(decodeSuggestionListRequest(packet)).toEqual({ beforeId: 12, limit: SUGGESTION_MAX_PAGE });

    const zero = encodeSuggestionListRequest({ beforeId: 0, limit: 0 });
    expect(decodeSuggestionListRequest(zero)).toEqual({ beforeId: 0, limit: 1 });

    const raw = Uint8Array.of(OpCode.C2S_SUGGESTION_LIST, 0, 0, 60);
    expect(decodeSuggestionListRequest(raw)).toEqual({ beforeId: 0, limit: SUGGESTION_MAX_PAGE });
    expect(decodeSuggestionListRequest(raw.subarray(0, 3))).toBeUndefined();
  });

  it('提交回执带服务端分配的 id 与距今秒数', () => {
    const packet = encodeSuggestionPosted(entry({ id: 65535, ageSec: 0 }));
    expect(packet[0]).toBe(OpCode.S2C_SUGGESTION_POSTED);
    const decoded = decodeSuggestionPosted(packet);
    expect(decoded).toEqual(entry({ id: 65535, ageSec: 0 }));
    expect(decodeSuggestionPosted(packet.subarray(0, 4))).toBeUndefined();
  });

  it('拒绝包是 2 字节定长，未知原因原样透传给客户端降级', () => {
    const packet = encodeSuggestionRejected(SUGGESTION_REJECT.Cooldown);
    expect(packet.byteLength).toBe(SUGGESTION_REJECT_BYTES);
    expect(decodeSuggestionRejected(packet)).toEqual({ reason: SUGGESTION_REJECT.Cooldown });
    expect(decodeSuggestionRejected(Uint8Array.of(OpCode.S2C_SUGGESTION_REJECTED))).toBeUndefined();
    expect(
      decodeSuggestionRejected(
        Uint8Array.of(OpCode.S2C_SUGGESTION_REJECTED, 99, 0),
      ),
    ).toBeUndefined();
  });
});

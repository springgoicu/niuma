import { decodeAppearance, encodeAppearance } from './appearance-codec';
import {
  CAREER_FIXED_BYTES,
  CAREER_FIXED_BYTES_LEGACY,
  CAREER_FIXED_BYTES_V2,
  CAREER_FIXED_BYTES_V3,
  CAREER_FIXED_BYTES_V4,
  CAREER_MAX_BYTES,
  CAREER_MIN_BYTES,
  CAREER_SEGMENT_MAX_BYTES,
  CAREER_VERSION,
  CAREER_VERSION_LEGACY,
  CAREER_VERSION_V2,
  CAREER_VERSION_V3,
  CAREER_VERSION_V4,
  dateToEpochDays,
  epochDaysToDate,
  sanitizeCareer,
  type CareerSummary,
} from './career';
import { ROLE_EXTENSION_BYTES, ROLE_EXTENSION_MAGIC } from './role';
import {
  APPEARANCE_BYTES,
  CAREER_EXTENSION_MAGIC,
  CHAT_HISTORY_FLAG,
  CHAT_HISTORY_MAX_PAGE,
  CHAT_HISTORY_PACKET_BUDGET,
  CHAT_REJECT_BYTES,
  DEVICE_EXTENSION_BYTES,
  DEVICE_EXTENSION_MAGIC,
  PONG_CLOCK_BYTES,
  FALLBACK_NICKNAME,
  MAX_CHAT_CHARS,
  MAX_MUSIC_BYTES,
  MAX_MUSIC_CHARS,
  MAX_MUSIC_DISPLAY_UNITS,
  MAX_NAME_BYTES,
  MAX_NAME_CHARS,
  MAX_STATUS_BYTES,
  MAX_STATUS_CHARS,
  MAX_STATUS_DISPLAY_UNITS,
  MOVE_PACKET_BYTES,
  MOVE_PACKET_WITH_TIMING_BYTES,
  MUSIC_EXTENSION_MAGIC,
  ONLINE_EXTENSION_BYTES,
  ONLINE_EXTENSION_MAGIC,
  QUEUE_REJECT_BYTES,
  QUEUE_STATUS_BYTES,
  REGION_POPULATION_BYTES,
  RESUME_BYTES,
  RESUME_VERSION,
  SESSION_EXTENSION_BYTES,
  SESSION_EXTENSION_MAGIC,
  STATUS_EXTENSION_MAGIC,
  AMBULANCE_PACKET_BYTES,
  JAIL_PACKET_BYTES,
  PATIENT_PACKET_BYTES,
  SYNC_CAPABILITY_MAGIC,
  SYNC_ENTRY_BYTES,
  SYNC_HEADER_BYTES,
  VENT_PACKET_BYTES,
  VENT_PACKET_WITH_FLAGS_BYTES,
  UID_EXTENSION_BYTES,
  UID_EXTENSION_MAGIC,
  VIP_EXTENSION_BYTES,
  VIP_EXTENSION_MAGIC,
  WELCOME_SESSION_BYTES,
  WELCOME_SESSION_MAGIC,
  WELCOME_VIP_BYTES,
  WELCOME_VIP_MAGIC,
} from './constants';
import { bytesToDeviceId, decodeUidCodeBytes, deviceIdToBytes, encodeUidCodeBytes } from './device';
import {
  PLAYER_EFFECT_FLAG_BLOCKED,
  PLAYER_EFFECT_FLAG_SELF,
  type PlayerEffectPacket,
} from './buffs';
import {
  BOARD_BYTES,
  BOARD_CELLS,
  BOARD_FLAG_REBUILT,
  BOARD_HEIGHT,
  BOARD_INK_COLORS,
  BOARD_MAX_ENTRIES_DOWN,
  BOARD_MAX_ENTRIES_UP,
  BOARD_WIDTH,
  normalizeBoardColor,
  packBoardCells,
  unpackBoardCells,
} from './board';
import { displayWidth } from './name';
import {
  SUGGESTION_LIST_FLAG,
  SUGGESTION_MAX_PAGE,
  SUGGESTION_PACKET_BUDGET,
  SUGGESTION_REJECT_BYTES,
  SUGGESTION_REPLY_MAX_CHARS,
  SUGGESTION_TEXT_MAX_CHARS,
  normalizeSuggestionStatus,
  truncateSuggestionText,
  type SuggestionEntryWire,
  type SuggestionListPacket,
  type SuggestionListRequest,
} from './suggestion';
import { DANMAKU_META_BYTES, normalizeDanmakuColor, normalizeDanmakuMode } from './danmaku';
import {
  dequantizeCoord,
  packState,
  quantizeCoord,
  unpackState,
} from './quantize';
import type {
  AmbulancePacket,
  CareerBroadcastPacket,
  CharacterAppearance,
  ChatHistoryEntry,
  ChatHistoryPacket,
  ChatHistoryRequest,
  ChatPacket,
  ChatSendPacket,
  JailPacket,
  LimitKind,
  MovePacket,
  PatientStatusPacket,
  QueueRejectedPacket,
  QueueStatusPacket,
  RegionPopulationPacket,
  ResumeState,
  SpawnPacket,
  SystemNoticePacket,
  VentEventPacket,
  WelcomePacket,
  ActivityPacket,
  ActivityReportPacket,
  BoardPaintPacket,
  BoardSnapshotPacket,
  FallEventPacket,
} from './types';
import { ACTIVITY_PACKET_BYTES, ACTIVITY_REPORT_BYTES, ACTIVITY_TEXT_MAX_BYTES } from './activity';
import {
  DAILY_QUEST_DEFS,
  MAX_WALLET_BALANCE,
  WALLET_MAX_LEDGER,
  WALLET_PACKET_BUDGET,
  type QuestClaimResultPacket,
  type WalletLedgerWire,
  type WalletStatePacket,
} from './economy';
import {
  AMBULANCE_FLAG_CARRYING,
  AMBULANCE_FLAG_SIREN,
  AMBULANCE_STATE,
  JAIL_FLAG_SELF,
  JAIL_PHASE,
  OpCode,
  PATIENT_STATE,
  QUEUE_REJECT_REASON,
} from './types';

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export class ByteWriter {
  private buf: Uint8Array;
  private view: DataView;
  offset = 0;

  constructor(size = 512) {
    this.buf = new Uint8Array(size);
    this.view = new DataView(this.buf.buffer);
  }

  reset(): void {
    this.offset = 0;
  }

  private ensure(extra: number): void {
    const need = this.offset + extra;
    if (need <= this.buf.length) return;
    let size = this.buf.length || 64;
    while (size < need) size *= 2;
    const next = new Uint8Array(size);
    next.set(this.buf);
    this.buf = next;
    this.view = new DataView(this.buf.buffer);
  }

  u8(value: number): this {
    this.ensure(1);
    this.view.setUint8(this.offset, value & 0xff);
    this.offset += 1;
    return this;
  }

  u16(value: number): this {
    this.ensure(2);
    this.view.setUint16(this.offset, value & 0xffff, true);
    this.offset += 2;
    return this;
  }

  u32(value: number): this {
    this.ensure(4);
    this.view.setUint32(this.offset, value >>> 0, true);
    this.offset += 4;
    return this;
  }

  i32(value: number): this {
    this.ensure(4);
    this.view.setInt32(this.offset, value | 0, true);
    this.offset += 4;
    return this;
  }

  i16(value: number): this {
    this.ensure(2);
    const clamped = Math.max(-0x8000, Math.min(0x7fff, Math.round(value) || 0));
    this.view.setInt16(this.offset, clamped, true);
    this.offset += 2;
    return this;
  }

  f32(value: number): this {
    this.ensure(4);
    this.view.setFloat32(this.offset, Number.isFinite(value) ? value : 0, true);
    this.offset += 4;
    return this;
  }

  raw(src: Uint8Array): this {
    this.ensure(src.length);
    this.buf.set(src, this.offset);
    this.offset += src.length;
    return this;
  }

  /** 写入 UTF-8（零临时 Uint8Array 分配），返回写入字节数 */
  utf8(text: string): number {
    if (text.length === 0) return 0;
    this.ensure(text.length * 3);
    const { written } = textEncoder.encodeInto(text, this.buf.subarray(this.offset));
    this.offset += written;
    return written;
  }

  /** 先写 u8 长度再写 UTF-8 内容，全程零额外数组分配 */
  utf8WithU8(text: string): this {
    const lenAt = this.offset;
    this.u8(0);
    const written = this.utf8(text);
    this.patchU8(lenAt, written);
    return this;
  }

  /** 先写 u16 长度再写 UTF-8 内容，全程零额外数组分配 */
  utf8WithU16(text: string): this {
    const lenAt = this.offset;
    this.u16(0);
    const written = this.utf8(text);
    this.patchU16(lenAt, written);
    return this;
  }

  /** 回填已知偏移处的 u16，用于「先留头部占位、后写数量」的同步包 */
  patchU16(at: number, value: number): void {
    this.view.setUint16(at, value & 0xffff, true);
  }

  /** 回填 u8：历史包要先写 flags 占位，装完这一页才能确定条数 */
  patchU8(at: number, value: number): void {
    this.view.setUint8(at, value & 0xff);
  }

  finish(): Uint8Array {
    return this.buf.subarray(0, this.offset);
  }
}

export class ByteReader {
  offset = 0;
  private view: DataView;
  private data: Uint8Array;

  constructor(data: Uint8Array) {
    this.data = data;
    this.view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  }

  get remaining(): number {
    return this.data.byteLength - this.offset;
  }

  u8(): number {
    const v = this.view.getUint8(this.offset);
    this.offset += 1;
    return v;
  }

  u16(): number {
    const v = this.view.getUint16(this.offset, true);
    this.offset += 2;
    return v;
  }

  u32(): number {
    const v = this.view.getUint32(this.offset, true);
    this.offset += 4;
    return v;
  }

  i32(): number {
    const v = this.view.getInt32(this.offset, true);
    this.offset += 4;
    return v;
  }

  i16(): number {
    const v = this.view.getInt16(this.offset, true);
    this.offset += 2;
    return v;
  }

  f32(): number {
    const v = this.view.getFloat32(this.offset, true);
    this.offset += 4;
    return v;
  }

  utf8(length: number): string {
    const slice = this.data.subarray(this.offset, this.offset + length);
    this.offset += length;
    return textDecoder.decode(slice);
  }

  bytes(length: number): Uint8Array {
    const slice = this.data.subarray(this.offset, this.offset + length);
    this.offset += length;
    return slice;
  }
}

/** 只读 opcode，避免为每个包构造完整 reader */
export function readOpCode(data: Uint8Array): number {
  return data.byteLength > 0 ? data[0]! : 0;
}

/**
 * 昵称钳制：字符数与字节数两把尺子同时生效。
 *
 * 只按字节截断会漏掉「16 个汉字」这条产品规则（48 字节刚好兜不住 4 字节 emoji 的组合），
 * 只按字符截断又会让 u8 长度字段溢出——两个条件都得在协议层守住，服务端才是权威。
 */
export function truncateName(name: string): string {
  const cleaned = name.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  const fallback = cleaned.length > 0 ? cleaned : FALLBACK_NICKNAME;
  let out = '';
  let chars = 0;
  let bytes = 0;
  // 按码点遍历：slice 会把 emoji 的代理对切成半个字符
  for (const ch of fallback) {
    if (chars >= MAX_NAME_CHARS) break;
    const size = textEncoder.encode(ch).length;
    if (bytes + size > MAX_NAME_BYTES) break;
    out += ch;
    chars += 1;
    bytes += size;
  }
  return out.length > 0 ? out : FALLBACK_NICKNAME;
}

export function truncateChat(text: string): string {
  const cleaned = text.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  let out = '';
  let count = 0;
  for (const ch of cleaned) {
    if (count >= MAX_CHAT_CHARS) break;
    out += ch;
    count += 1;
  }
  return out;
}

/**
 * 状态标签钳制：显示宽 / 码点 / 字节三重尺子同时生效，空串表示「没有状态」。
 *
 * 与 `truncateName` 的两点不同：
 * 1) 空输入是合法结果，不做兜底（清除状态就是发空串）；
 * 2) 多一把显示宽尺子——16 个单位就是 8 个汉字或 8 个 emoji，超出部分直接丢，
 *    不补省略号：状态在头顶独占一行，省略号白占一个身位还看不清。
 */
export function truncateStatus(text: string | undefined | null): string {
  if (typeof text !== 'string') return '';
  const cleaned = text.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (cleaned.length === 0) return '';
  let out = '';
  let chars = 0;
  let bytes = 0;
  let width = 0;
  // 按码点遍历：slice 会把 emoji 的代理对切成半个字符
  for (const ch of cleaned) {
    if (chars >= MAX_STATUS_CHARS) break;
    const size = textEncoder.encode(ch).length;
    if (bytes + size > MAX_STATUS_BYTES) break;
    const w = displayWidth(ch);
    if (width + w > MAX_STATUS_DISPLAY_UNITS) break;
    out += ch;
    chars += 1;
    bytes += size;
    width += w;
  }
  return out.trim();
}

/**
 * 正在听歌名钳制：与状态共用「显示宽 / 码点 / 字节」三把尺子，
 * 但超宽时预留 1 显示宽补省略号——歌名被截断是常态，头顶要能一眼看出还有后半截。
 */
export function truncateMusic(text: string | undefined | null): string {
  if (typeof text !== 'string') return '';
  const cleaned = text.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
  if (cleaned.length === 0) return '';

  const cut = (limit: number): string => {
    let out = '';
    let chars = 0;
    let bytes = 0;
    let width = 0;
    // 按码点遍历：slice 会把 emoji 的代理对切成半个字符
    for (const ch of cleaned) {
      if (chars >= MAX_MUSIC_CHARS) break;
      const size = textEncoder.encode(ch).length;
      if (bytes + size > MAX_MUSIC_BYTES) break;
      const w = displayWidth(ch);
      if (width + w > limit) break;
      out += ch;
      chars += 1;
      bytes += size;
      width += w;
    }
    return out;
  };

  const whole = cut(MAX_MUSIC_DISPLAY_UNITS);
  // 长度一致说明一个码点都没丢：短标题原样返回，不白挂省略号
  if (whole.length === cleaned.length) return whole;
  const head = cut(MAX_MUSIC_DISPLAY_UNITS - 1);
  return head.length > 0 ? `${head}…` : '';
}

/** 写进调用方复用的缓冲：客户端 20Hz 上行不必每次都新建一条 14 字节包 */
export function encodeMoveInto(writer: ByteWriter, packet: MovePacket): void {
  writer.u8(OpCode.C2S_MOVE).u16(packet.id).u16(packet.x).u16(packet.y).u8(packet.state);
  if (packet.clientSequence !== undefined && packet.clientTimestampMs !== undefined) {
    writer.u16(packet.clientSequence).u32(packet.clientTimestampMs);
  }
}

/** 编码移动包，支持带或不带序号和时间戳 */
export function encodeMove(packet: MovePacket): Uint8Array {
  const writer = new ByteWriter(MOVE_PACKET_WITH_TIMING_BYTES);
  encodeMoveInto(writer, packet);
  return writer.finish();
}

export function decodeMove(data: Uint8Array, out?: MovePacket): MovePacket {
  const len = data.byteLength;
  if (len !== MOVE_PACKET_BYTES && len !== MOVE_PACKET_WITH_TIMING_BYTES) {
    throw new Error(`move packet must be ${MOVE_PACKET_BYTES} or ${MOVE_PACKET_WITH_TIMING_BYTES} bytes, got ${len}`);
  }
  if (data[0] !== OpCode.C2S_MOVE) throw new Error(`unexpected opcode ${data[0]}`);
  // 直接按字节取小端值：DataView 是每包一次的分配，200 人 20Hz 就是 4000 个/秒，
  // 而这里只有 4-7 个字段，手写移位比构造视图更快也更干净。
  const packet = out ?? ({} as MovePacket);
  packet.id = data[1]! | (data[2]! << 8);
  packet.x = data[3]! | (data[4]! << 8);
  packet.y = data[5]! | (data[6]! << 8);
  packet.state = data[7]!;
  if (len === MOVE_PACKET_WITH_TIMING_BYTES) {
    packet.clientSequence = data[8]! | (data[9]! << 8);
    packet.clientTimestampMs =
      (data[10]! | (data[11]! << 8) | (data[12]! << 16) | (data[13]! << 24)) >>> 0;
  }
  return packet;
}

export function writeSyncHeader(writer: ByteWriter, tick: number, count: number): void {
  writer.u8(OpCode.S2C_SYNC_ENTITIES).u32(tick).u16(count);
}

/**
 * 条目写入用标量参数而不是 `EntitySnapshot` 对象。
 *
 * Tick 里这张表是 O(可见性边数) 的：200 人全同屏时每 Tick 4 万次。
 * 传对象会让服务端在稳态下每秒造出 80 万个短命字面量，GC 一响就是一整帧。
 * 4 个标量没有任何需要归还的生命周期，比对象池更彻底。
 */
export function writeSyncEntry(writer: ByteWriter, id: number, x: number, y: number, state: number): void {
  writer.u16(id).u16(x).u16(y).u8(state);
}

/**
 * 读同步包的服务端发送序号（包头偏移 1..4）。
 */
export function readSyncTick(data: Uint8Array): number {
  if (data.byteLength < SYNC_HEADER_BYTES) {
    throw new Error(`sync packet too short: ${data.byteLength}`);
  }
  if (data[0] !== OpCode.S2C_SYNC_ENTITIES) throw new Error('not a sync packet');
  return (data[1]! | (data[2]! << 8) | (data[3]! << 16) | (data[4]! << 24)) >>> 0;
}

/**
 * 逐条消费同步包，不建数组、不建对象。
 *
 * 统一 u16 实体 ID + 1/8px 定点坐标 + state = 固定 7 字节条目。
 * 返回条目数。格式错误仍抛异常。
 */
export function readSync(
  data: Uint8Array,
  visit: (id: number, x: number, y: number, state: number) => void,
): number {
  if (data.byteLength < SYNC_HEADER_BYTES) {
    throw new Error(`sync packet too short: ${data.byteLength}`);
  }
  if (data[0] !== OpCode.S2C_SYNC_ENTITIES) throw new Error('not a sync packet');
  const count = data[5]! | (data[6]! << 8);
  if (data.byteLength - SYNC_HEADER_BYTES !== count * SYNC_ENTRY_BYTES) {
    throw new Error(
      `sync payload mismatch: ${data.byteLength - SYNC_HEADER_BYTES} vs ${count}×${SYNC_ENTRY_BYTES}`,
    );
  }
  let at = SYNC_HEADER_BYTES;
  for (let i = 0; i < count; i += 1) {
    visit(
      data[at]! | (data[at + 1]! << 8),
      data[at + 2]! | (data[at + 3]! << 8),
      data[at + 4]! | (data[at + 5]! << 8),
      data[at + 6]!,
    );
    at += SYNC_ENTRY_BYTES;
  }
  return count;
}

  // ---------------------------------------------------------------------------
  // 考勤摘要：HELLO / SPAWN 尾部段与 C2S_CAREER / S2C_CAREER
  // ---------------------------------------------------------------------------

  /**
   * 考勤摘要 payload（`CAREER_FIXED_BYTES` 为 v5 不含省份的定长部分）：
   *
   * `[version u8][firstJoinDays u16][todayMinutes u16][provinceLen u8][province nB]`
   *
   * 全部小端；日期用距 2000-01-01 的天数，0 表示未上报。
   * 只编码今天：历史累计不再进入协议；v5 解码器仍能解 v4 / v3 / v2 / v1 旧包。
   */
  export function encodeCareer(career: CareerSummary): Uint8Array {
    const safe = sanitizeCareer(career);
    const provinceBytes = textEncoder.encode(safe.province);
    const out = new Uint8Array(CAREER_FIXED_BYTES + provinceBytes.length);
    const view = new DataView(out.buffer);
    let at = 0;
    out[at++] = CAREER_VERSION;
    view.setUint16(at, dateToEpochDays(safe.firstJoinDate), true);
    at += 2;
    view.setUint16(at, safe.todayMinutes, true);
    at += 2;
    out[at++] = provinceBytes.length;
    out.set(provinceBytes, at);
    return out;
  }

  /**
   * 解一条摘要。长度不足、版本不认识、省份长度越界都回退 `undefined`：
   * 展示层据此显示「未上报」，而不是拿 0 冒充真实工时。
   *
   * v5 只读入职日期、今日工时与省份；v1/v2 只映射今日工时。
   * v4 / v3 仍可解码，但其中的行为字段已不再进入契约。
   */
  export function decodeCareer(
    data: Uint8Array,
    offset = 0,
    length = data.length - offset,
  ): CareerSummary | undefined {
    if (
      length < CAREER_MIN_BYTES ||
      length > CAREER_MAX_BYTES ||
      offset < 0 ||
      offset + length > data.length
    ) {
      return undefined;
    }
    const version = data[offset]!;
    if (
      version !== CAREER_VERSION &&
      version !== CAREER_VERSION_V4 &&
      version !== CAREER_VERSION_V3 &&
      version !== CAREER_VERSION_V2 &&
      version !== CAREER_VERSION_LEGACY
    ) {
      return undefined;
    }
    const fixedBytes =
      version === CAREER_VERSION
        ? CAREER_FIXED_BYTES
        : version === CAREER_VERSION_V4
          ? CAREER_FIXED_BYTES_V4
          : version === CAREER_VERSION_V3
            ? CAREER_FIXED_BYTES_V3
            : version === CAREER_VERSION_V2
              ? CAREER_FIXED_BYTES_V2
              : CAREER_FIXED_BYTES_LEGACY;
    if (length < fixedBytes) return undefined;

    const view = new DataView(data.buffer, data.byteOffset + offset, length);
    const firstJoinDays = view.getUint16(1, true);

    // v5：`[version][firstJoinDays u16][todayMinutes u16][provinceLen][province]`
    if (version === CAREER_VERSION) {
      const todayMinutes = view.getUint16(3, true);
      const provinceLength = data[offset + 5] ?? 0;
      const provinceAt = offset + 6;
      const available = Math.max(0, offset + length - provinceAt);
      const province =
        provinceLength > 0 && provinceLength <= available
          ? textDecoder.decode(data.subarray(provinceAt, provinceAt + provinceLength))
          : '';
      return sanitizeCareer({
        firstJoinDate: epochDaysToDate(firstJoinDays),
        todayMinutes,
        province,
      });
    }

    // v1/v2：只映射今日工时，历史累计不灌进今日字段
    if (version === CAREER_VERSION_V2 || version === CAREER_VERSION_LEGACY) {
      const todayMinutes = view.getUint16(9, true);
      const provinceLengthAt = version === CAREER_VERSION_V2 ? 35 : 33;
      const provinceLength = data[offset + provinceLengthAt] ?? 0;
      const provinceAt = offset + provinceLengthAt + 1;
      const available = Math.max(0, offset + length - provinceAt);
      const province =
        provinceLength > 0 && provinceLength <= available
          ? textDecoder.decode(data.subarray(provinceAt, provinceAt + provinceLength))
          : '';
      return sanitizeCareer({
        firstJoinDate: epochDaysToDate(firstJoinDays),
        todayMinutes,
        province,
      });
    }

    // v3/v4：今日工时固定在偏移 3；省份位置随版本变化，行为字段直接忽略
    const todayMinutes = view.getUint16(3, true);
    const provinceLengthAt = version === CAREER_VERSION_V4 ? 23 : 17;
    const provinceLength = data[offset + provinceLengthAt] ?? 0;
    const provinceAt = offset + provinceLengthAt + 1;
    const available = Math.max(0, offset + length - provinceAt);
    const province =
      provinceLength > 0 && provinceLength <= available
        ? textDecoder.decode(data.subarray(provinceAt, provinceAt + provinceLength))
        : '';
    return sanitizeCareer({
      firstJoinDate: epochDaysToDate(firstJoinDays),
      todayMinutes,
      province,
    });
  }

  /** 独立编码一条尾部段：服务端按玩家缓存它，避免 200 人同秒入场时重复编码。 */
  export function encodeCareerSegment(career: CareerSummary): Uint8Array {
    const payload = encodeCareer(career);
    const segment = new Uint8Array(2 + payload.length);
    segment[0] = CAREER_EXTENSION_MAGIC;
    segment[1] = payload.length;
    segment.set(payload, 2);
    return segment;
  }

  /** 写 HELLO / SPAWN 尾部的 `[0xfc][len u8][payload]`；没有摘要时一个字节都不写。 */
  export function writeCareerSegment(writer: ByteWriter, career: CareerSummary | undefined): void {
    if (!career) return;
    const payload = encodeCareer(career);
    writer.u8(CAREER_EXTENSION_MAGIC).u8(payload.length).raw(payload);
  }

  /**
   * career 段在包里的总字节数（魔数 + 长度字节 + payload）。
   * 段不合法返回 0；`readCareerSegment` 与后续会话段的定位共用这一份校验。
   */
  export function careerSegmentSizeAt(data: Uint8Array, offset: number): number {
    if (data.length - offset < 2 || data[offset] !== CAREER_EXTENSION_MAGIC) return 0;
    const length = data[offset + 1]!;
    if (length < CAREER_MIN_BYTES || length > CAREER_MAX_BYTES) return 0;
    if (data.length - offset - 2 < length) return 0;
    return 2 + length;
  }

  /** 读尾部段；不是 career 段或长度不合法都返回 undefined，不消费调用方的 offset。 */
  export function readCareerSegment(data: Uint8Array, offset: number): CareerSummary | undefined {
    const total = careerSegmentSizeAt(data, offset);
    if (total === 0) return undefined;
    return decodeCareer(data, offset + 2, total - 2);
  }

  /** 补报：`[op 0x22][len u8][payload]` */
  export function encodeCareerReport(career: CareerSummary): Uint8Array {
    const payload = encodeCareer(career);
    const writer = new ByteWriter(2 + payload.length);
    writer.u8(OpCode.C2S_CAREER).u8(payload.length).raw(payload);
    return writer.finish();
  }

  /** 补报解码：坏包返回 undefined，服务端静默丢弃。 */
  export function decodeCareerReport(data: Uint8Array): CareerSummary | undefined {
    if (data.length < 2 || data[0] !== OpCode.C2S_CAREER) return undefined;
    const length = data[1]!;
    if (length < CAREER_MIN_BYTES || data.length - 2 < length) return undefined;
    return decodeCareer(data, 2, length);
  }

  /** 广播：`[op 0x23][entityId u16][len u8][payload]` */
  export function encodeCareerBroadcastInto(writer: ByteWriter, packet: CareerBroadcastPacket): void {
    const payload = encodeCareer(packet.career);
    writer.u8(OpCode.S2C_CAREER).u16(packet.entityId).u8(payload.length).raw(payload);
  }

  export function encodeCareerBroadcast(packet: CareerBroadcastPacket): Uint8Array {
    const payload = encodeCareer(packet.career);
    const writer = new ByteWriter(4 + payload.length);
    writer.u8(OpCode.S2C_CAREER).u16(packet.entityId).u8(payload.length).raw(payload);
    return writer.finish();
  }

  export function decodeCareerBroadcast(data: Uint8Array): CareerBroadcastPacket | undefined {
    if (data.length < 4 || data[0] !== OpCode.S2C_CAREER) return undefined;
    const entityId = (data[1]! | (data[2]! << 8)) & 0xffff;
    const length = data[3]!;
    if (length < CAREER_MIN_BYTES || data.length - 4 < length) return undefined;
    const career = decodeCareer(data, 4, length);
    return career ? { entityId, career } : undefined;
  }

  /**
   * 入场资料的「不变部分」：`[nameLen u8][nameBytes][appearance 32B]`。
   *
   * 新玩家入场时要给视野内所有人各发一份 spawn，但除了坐标与状态，内容完全一样。
   * 原实现每份都重新跑一遍 `TextEncoder.encode` + `encodeAppearance`（内部再分配 32 字节数组
   * 与 DataView，并做 11 次 sanitize），200 人同秒涌入时是 4 万次重复编码——这就是
   * README 里那次 158ms 长帧的根因。名字与外观在一局内不变，算一次存着即可。
   */
  export function buildSpawnBody(
    name: string,
    appearance: CharacterAppearance,
    status = '',
    /** 正在听的歌名：空串表示没在听，一个字节都不写 */
    music = '',
  ): Uint8Array {
    const nameBytes = textEncoder.encode(name);
    // 没设状态就不追加任何字节：包体与上一版完全一致，旧客户端不需要理解这段
    const statusBytes = textEncoder.encode(truncateStatus(status));
    const musicBytes = textEncoder.encode(truncateMusic(music));
    const body = new Uint8Array(
      1 +
        nameBytes.length +
        APPEARANCE_BYTES +
        (statusBytes.length > 0 ? 1 : 0) +
        statusBytes.length +
        (musicBytes.length > 0 ? 2 : 0) +
        musicBytes.length,
    );
    body[0] = nameBytes.length;
    body.set(nameBytes, 1);
    body.set(encodeAppearance(appearance), 1 + nameBytes.length);
    let at = 1 + nameBytes.length + APPEARANCE_BYTES;
    if (statusBytes.length > 0) {
      body[at] = statusBytes.length;
      body.set(statusBytes, at + 1);
      at += 1 + statusBytes.length;
    }
    // 正在听：`[0xf3][len u8][utf8]`，紧跟在状态段之后、在线秒数段之前
    if (musicBytes.length > 0) {
      body[at] = MUSIC_EXTENSION_MAGIC;
      body[at + 1] = musicBytes.length;
      body.set(musicBytes, at + 2);
    }
    return body;
  }

  /** 用现成的 body 拼一个完整 spawn 包：坐标与状态每次都写，保证入场位置不过期 */
  export function encodeSpawnInto(
    writer: ByteWriter,
    id: number,
    x: number,
    y: number,
    state: number,
    body: Uint8Array,
    onlineSec?: number,
    career?: CareerSummary,
    /** 调用方已缓存的整段（服务端按玩家缓存）；优先级高于 career */
    careerSegment?: Uint8Array,
    /** 实体角色（0 普通 / 1 保安）：只有保安才写 2 字节尾段 */
    role?: number,
    /** 是否创始 VIP：只有 true 才写 2 字节尾段 */
    vip?: boolean,
    /** 公开唯一用户 ID（`NM-XXXXXXXX`）：有效才写 9 字节尾段 */
    uid?: string,
  ): void {
    writer.u8(OpCode.S2C_ENTITY_SPAWN).u16(id).u16(x).u16(y).u8(state).raw(body);
    // 在线秒数每秒变化，不能进 spawnBody 缓存；只有调用方现算时才追加这一段
    if (onlineSec !== undefined) writer.u8(ONLINE_EXTENSION_MAGIC).u32(onlineSec);
    if (careerSegment) writer.raw(careerSegment);
    else writeCareerSegment(writer, career);
    writeRoleSegment(writer, role);
    writeVipSegment(writer, vip);
    writeUidSegment(writer, uid);
  }

  export function encodeSpawn(packet: SpawnPacket): Uint8Array {
    const body = buildSpawnBody(packet.name, packet.appearance, packet.status, packet.music);
    const writer = new ByteWriter(
      6 +
      body.length +
      ONLINE_EXTENSION_BYTES +
      CAREER_SEGMENT_MAX_BYTES +
      ROLE_EXTENSION_BYTES +
      VIP_EXTENSION_BYTES +
      UID_EXTENSION_BYTES,
    );
    encodeSpawnInto(
      writer,
      packet.id,
      packet.x,
      packet.y,
      packet.state,
      body,
      packet.onlineSec,
      packet.career,
      undefined,
      packet.role,
      packet.vip,
      packet.uid,
    );
    return writer.finish();
  }

  export function decodeSpawn(data: Uint8Array): SpawnPacket {
    const reader = new ByteReader(data);
    if (reader.u8() !== OpCode.S2C_ENTITY_SPAWN) throw new Error('not a spawn packet');
    const id = reader.u16();
    const x = reader.u16();
    const y = reader.u16();
    const state = reader.u8();
    const nameLength = reader.u8();
    const name = reader.utf8(nameLength);
    const appearance = decodeAppearance(data, reader.offset);
    reader.offset += APPEARANCE_BYTES;
    // 旧服务端的入场包没有状态段：剩余 0 字节即「没设置」，不能因此拒收整条 spawn。
    // 0xf3 / 0xfe / 0xfc / 0xfd / 0xf5 / 0xf4 是扩展段的魔数，不是状态长度，必须先排除再按长度读状态。
    let status = '';
    if (
      reader.remaining >= 1 &&
      data[reader.offset] !== MUSIC_EXTENSION_MAGIC &&
      data[reader.offset] !== ONLINE_EXTENSION_MAGIC &&
      data[reader.offset] !== CAREER_EXTENSION_MAGIC &&
      data[reader.offset] !== ROLE_EXTENSION_MAGIC &&
      data[reader.offset] !== VIP_EXTENSION_MAGIC &&
      data[reader.offset] !== UID_EXTENSION_MAGIC
    ) {
      const statusLength = reader.u8();
      // 长度字段与剩余字节不符说明包被截断或伪造：丢掉状态而不是猜半个字符
      status = statusLength <= reader.remaining ? truncateStatus(reader.utf8(statusLength)) : '';
    }
    // 正在听段：旧服务端没有这一段，按「没在听」处理
    let music = '';
    if (reader.remaining >= 2 && data[reader.offset] === MUSIC_EXTENSION_MAGIC) {
      reader.u8();
      const musicLength = reader.u8();
      music = musicLength <= reader.remaining ? truncateMusic(reader.utf8(musicLength)) : '';
    }
    // 在线秒数段：旧服务端没有这 5 字节，按 undefined 回退「首次看到起算」
    let onlineSec: number | undefined;
    if (reader.remaining >= ONLINE_EXTENSION_BYTES && data[reader.offset] === ONLINE_EXTENSION_MAGIC) {
      reader.u8();
      onlineSec = reader.u32();
    }
    // 考勤摘要段：旧服务端没有这一段，按 undefined 显示「未上报」
    const careerOffset = reader.offset;
    const career = readCareerSegment(data, careerOffset);
    // 角色段追加在 career 段之后：旧客户端读到 0xfd 会当作非法状态长度并忽略尾段
    const roleOffset = careerOffset + careerSegmentSizeAt(data, careerOffset);
    const role = readRoleSegment(data, roleOffset);
    const vipOffset = roleOffset + (role !== undefined ? ROLE_EXTENSION_BYTES : 0);
    const vip = readVipSegment(data, vipOffset);
    const uidOffset = vipOffset + (vip !== undefined ? VIP_EXTENSION_BYTES : 0);
    const uid = readUidSegment(data, uidOffset);
    const packet: SpawnPacket = { id, x, y, state, name, appearance, status };
    if (music.length > 0) packet.music = music;
    if (onlineSec !== undefined) packet.onlineSec = onlineSec;
    if (career) packet.career = career;
    if (role !== undefined) packet.role = role;
    if (vip !== undefined) packet.vip = vip;
    if (uid !== undefined) packet.uid = uid;
    return packet;
  }

  /** 写进调用方复用的缓冲：一次视野重算可能连发几十条 despawn，不必每条都新建 */
  export function encodeDespawnInto(writer: ByteWriter, id: number, reason = 0): void {
    writer.u8(OpCode.S2C_ENTITY_DESPAWN).u16(id).u8(reason);
  }

  export function encodeDespawn(id: number, reason = 0): Uint8Array {
    const writer = new ByteWriter(4);
    encodeDespawnInto(writer, id, reason);
    return writer.finish();
  }

  export function decodeDespawn(data: Uint8Array): { id: number; reason: number } {
    const reader = new ByteReader(data);
    if (reader.u8() !== OpCode.S2C_ENTITY_DESPAWN) throw new Error('not a despawn packet');
    return { id: reader.u16(), reason: reader.u8() };
  }

  /** spawn 尾段：`[0xfd][role u8]`；普通角色一个字节都不写，旧包体不变。 */
  export function writeRoleSegment(writer: ByteWriter, role: number | undefined): void {
    if (role === undefined || !Number.isFinite(role) || role <= 0) return;
    writer.u8(ROLE_EXTENSION_MAGIC).u8(Math.min(0xff, Math.floor(role)));
  }

  /** 读 spawn 尾段；不是角色段或长度不足返回 undefined，不消费调用方 offset。 */
  export function readRoleSegment(data: Uint8Array, offset: number): number | undefined {
    if (data.length - offset < ROLE_EXTENSION_BYTES || data[offset] !== ROLE_EXTENSION_MAGIC) {
      return undefined;
    }
    return data[offset + 1]!;
  }

  /** spawn 尾段：`[0xf5][flags u8]`；只有创始 VIP 才写 */
  export function writeVipSegment(writer: ByteWriter, vip: boolean | undefined): void {
    if (!vip) return;
    writer.u8(VIP_EXTENSION_MAGIC).u8(1);
  }

  export function readVipSegment(data: Uint8Array, offset: number): boolean | undefined {
    if (data.length - offset < VIP_EXTENSION_BYTES || data[offset] !== VIP_EXTENSION_MAGIC) {
      return undefined;
    }
    return (data[offset + 1]! & 1) !== 0;
  }

  /** spawn 尾段：`[0xf4][8 ASCII bytes]`；只有合法 uid 才写 */
  export function writeUidSegment(writer: ByteWriter, uid: string | undefined): void {
    const codeBytes = encodeUidCodeBytes(uid);
    if (!codeBytes) return;
    writer.u8(UID_EXTENSION_MAGIC).raw(codeBytes);
  }

  export function readUidSegment(data: Uint8Array, offset: number): string | undefined {
    if (data.length - offset < UID_EXTENSION_BYTES || data[offset] !== UID_EXTENSION_MAGIC) {
      return undefined;
    }
    return decodeUidCodeBytes(data.subarray(offset + 1, offset + UID_EXTENSION_BYTES));
  }

  /**
   * 发泄结算：`[op][attackerId u16][targetId u16][x u16][y u16]`，9 字节定长。
   *
   * 一次性事件通道，不属于 20Hz 同步包，只补 Tick 表达不了的两件事：
   * 「谁打到谁」让旁观者能把倒地归因到具体的人（音效、台词、镜头都有对象），
   * 「受害者坐标」让对方越过 128px 的本地和解阈值，直接贴到服务端算出的落点上。
   */
  export function encodeVentInto(
    writer: ByteWriter,
    attackerId: number,
    targetId: number,
    x: number,
    y: number,
  ): void {
    writer.u8(OpCode.S2C_VENT).u16(attackerId).u16(targetId).u16(x).u16(y);
  }

  export function encodeVent(
    attackerId: number,
    targetId: number,
    x: number,
    y: number,
  ): Uint8Array {
    const writer = new ByteWriter(VENT_PACKET_BYTES);
    writer.u8(OpCode.S2C_VENT).u16(attackerId).u16(targetId).u16(x).u16(y);
    encodeVentInto(writer, attackerId, targetId, x, y);
    return writer.finish();
  }

  export function decodeVent(data: Uint8Array): VentEventPacket {
    if (data.byteLength !== VENT_PACKET_BYTES && data.byteLength !== VENT_PACKET_WITH_FLAGS_BYTES) {
      throw new Error(
        `vent packet must be ${VENT_PACKET_BYTES} or ${VENT_PACKET_WITH_FLAGS_BYTES} bytes, got ${data.byteLength}`,
      );
    }
    const reader = new ByteReader(data);
    if (reader.u8() !== OpCode.S2C_VENT) throw new Error('not a vent packet');
    const attackerId = reader.u16();
    const targetId = reader.u16();
    // 坐标保持量化口径：调用方用 dequantizeCoord 还原成世界像素，与移动包同一把尺子
    const x = reader.u16();
    const y = reader.u16();
    return { attackerId, targetId, x, y };
  }

  /**
   * 小黑屋处置：`[op][entityId u16][phase u8][flags u8][seconds u16][guardId u16]`，9 字节定长。
   *
   * 只表达「谁、到了哪个阶段、跟着哪个保安」，不传坐标：押送位移继续走 20Hz Tick，
   * 避免为一次执法事件新开一条高频包。`seconds` 字段保留，当前恒为 0（无禁足时长）。
   */
export function encodeJailInto(writer: ByteWriter, packet: JailPacket): void {
  if (packet.phase < JAIL_PHASE.Warn || packet.phase > JAIL_PHASE.Released) {
    throw new Error(`jail phase out of range: ${packet.phase}`);
  }
  const flags = packet.self ? JAIL_FLAG_SELF : 0;
  writer
    .u8(OpCode.S2C_JAIL)
    .u16(Math.max(0, Math.min(0xffff, packet.entityId)))
    .u8(packet.phase)
    .u8(flags)
    .u16(Math.max(0, Math.min(0xffff, packet.seconds)))
    .u16(Math.max(0, Math.min(0xffff, packet.guardId)));
}

    export function encodeJail(packet: JailPacket): Uint8Array {
      const writer = new ByteWriter(JAIL_PACKET_BYTES);
      encodeJailInto(writer, packet);
      return writer.finish();
    }

    export function decodeJail(data: Uint8Array): JailPacket {
      if (data.byteLength !== JAIL_PACKET_BYTES) {
        throw new Error(`jail packet must be ${JAIL_PACKET_BYTES} bytes, got ${data.byteLength}`);
      }
      const reader = new ByteReader(data);
      if (reader.u8() !== OpCode.S2C_JAIL) throw new Error('not a jail packet');
      const entityId = reader.u16();
      const phase = reader.u8();
      if (phase < JAIL_PHASE.Warn || phase > JAIL_PHASE.Released) {
        throw new Error(`jail phase out of range: ${phase}`);
      }
      const flags = reader.u8();
      const seconds = reader.u16();
      const guardId = reader.u16();
      return { entityId, phase, self: (flags & JAIL_FLAG_SELF) !== 0, seconds, guardId };
    }

    /**
     * 救护车同步：`[op][id u8][state u8][x u16][y u16][flags u8]`，8 字节定长。
     *
     * 坐标与 Tick 同一把量化尺子；警灯与载员走 flags，不新增字段。
     * 停靠静止时的去脏由发送端负责。
     */
export function encodeAmbulanceInto(writer: ByteWriter, packet: AmbulancePacket): void {
  if (packet.id < 0 || packet.id > 0xff) throw new Error(`ambulance id out of range: ${packet.id}`);
  if (
    packet.state !== AMBULANCE_STATE.Idle &&
    packet.state !== AMBULANCE_STATE.Dispatched &&
    packet.state !== AMBULANCE_STATE.Transporting &&
    packet.state !== AMBULANCE_STATE.Returning
  ) {
    throw new Error(`ambulance state out of range: ${packet.state}`);
  }
  const flags =
    (packet.flags & AMBULANCE_FLAG_SIREN ? AMBULANCE_FLAG_SIREN : 0) |
    (packet.flags & AMBULANCE_FLAG_CARRYING ? AMBULANCE_FLAG_CARRYING : 0);
  writer
    .u8(OpCode.S2C_AMBULANCE)
    .u8(packet.id)
    .u8(packet.state)
    .u16(quantizeCoord(packet.x))
    .u16(quantizeCoord(packet.y))
    .u8(flags);
}

      export function encodeAmbulance(packet: AmbulancePacket): Uint8Array {
        const writer = new ByteWriter(AMBULANCE_PACKET_BYTES);
        encodeAmbulanceInto(writer, packet);
        return writer.finish();
      }

      export function decodeAmbulance(data: Uint8Array): AmbulancePacket {
        if (data.byteLength !== AMBULANCE_PACKET_BYTES) {
          throw new Error(`ambulance packet must be ${AMBULANCE_PACKET_BYTES} bytes, got ${data.byteLength}`);
        }
        const reader = new ByteReader(data);
        if (reader.u8() !== OpCode.S2C_AMBULANCE) throw new Error('not an ambulance packet');
        const id = reader.u8();
        const state = reader.u8();
        if (state > AMBULANCE_STATE.Returning) throw new Error(`ambulance state out of range: ${state}`);
        const x = dequantizeCoord(reader.u16());
        const y = dequantizeCoord(reader.u16());
        const flags = reader.u8();
        return { id, state: state as AmbulancePacket['state'], x, y, flags };
      }

      /** 伤员状态：`[op][entityId u16][state u8][seconds u16]`，6 字节定长。 */
export function encodePatientStatusInto(writer: ByteWriter, packet: PatientStatusPacket): void {
  if (
    packet.state !== PATIENT_STATE.None &&
    packet.state !== PATIENT_STATE.Incapacitated &&
    packet.state !== PATIENT_STATE.Treating &&
    packet.state !== PATIENT_STATE.Shielded
  ) {
    throw new Error(`patient state out of range: ${packet.state}`);
  }
  writer
    .u8(OpCode.S2C_PATIENT)
    .u16(Math.max(0, Math.min(0xffff, packet.entityId)))
    .u8(packet.state)
    .u16(Math.max(0, Math.min(0xffff, Math.round(packet.seconds))));
}

        export function encodePatientStatus(packet: PatientStatusPacket): Uint8Array {
          const writer = new ByteWriter(PATIENT_PACKET_BYTES);
          encodePatientStatusInto(writer, packet);
          return writer.finish();
        }

        export function decodePatientStatus(data: Uint8Array): PatientStatusPacket {
          if (data.byteLength !== PATIENT_PACKET_BYTES) {
            throw new Error(`patient packet must be ${PATIENT_PACKET_BYTES} bytes, got ${data.byteLength}`);
          }
          const reader = new ByteReader(data);
          if (reader.u8() !== OpCode.S2C_PATIENT) throw new Error('not a patient packet');
          const entityId = reader.u16();
          const state = reader.u8();
          if (state > PATIENT_STATE.Shielded) throw new Error(`patient state out of range: ${state}`);
          const seconds = reader.u16();
          return { entityId, state: state as PatientStatusPacket['state'], seconds };
        }

        /**
         * 聊天包布局：文本前先写 2 字节弹幕元数据。
         *
         * `C2S_CHAT`             = `[op u8][colorIndex u8][danmakuMode u8][len u16][utf8]`
         * `S2C_CHAT_BROADCAST`   = `[op u8][entityId u16][msgId u16][colorIndex u8][danmakuMode u8][len u16][utf8]`
         *
         * 这是一次有意破坏兼容的硬切：旧客户端会把 colorIndex 读成长度高字节。
         * 发布保障是构建版本强制刷新，不做双格式分支。
         */
        const CHAT_SEND_FIXED_BYTES = 3 + DANMAKU_META_BYTES;
        const CHAT_BROADCAST_FIXED_BYTES = 7 + DANMAKU_META_BYTES;

        export function encodeChatBroadcastInto(writer: ByteWriter, packet: ChatPacket): void {
          writer
            .u8(OpCode.S2C_CHAT_BROADCAST)
            .u16(packet.entityId)
            .u16(packet.msgId)
            .u8(normalizeDanmakuColor(packet.colorIndex))
            .u8(normalizeDanmakuMode(packet.danmakuMode))
            .utf8WithU16(packet.text);
          if (packet.senderName !== undefined || packet.senderSpecies !== undefined) {
            writer.utf8WithU8(packet.senderName ? truncateName(packet.senderName) : '');
            writer.u8(packet.senderSpecies === 'horse' ? 1 : 0);
          }
        }

        export function encodeChatBroadcast(packet: ChatPacket): Uint8Array {
          const bytes = textEncoder.encode(packet.text);
          const hasMeta = packet.senderName !== undefined || packet.senderSpecies !== undefined;
          const nameBytes =
            hasMeta && packet.senderName ? textEncoder.encode(truncateName(packet.senderName)) : null;
          const extraBytes = hasMeta ? 2 + (nameBytes ? nameBytes.length : 0) : 0;
          const writer = new ByteWriter(CHAT_BROADCAST_FIXED_BYTES + bytes.length + extraBytes);
          writer
            .u8(OpCode.S2C_CHAT_BROADCAST)
            .u16(packet.entityId)
            .u16(packet.msgId)
            // 编码端也归一化：服务端已经把值钳过一遍，这里防的是自造包与浮点残留
            .u8(normalizeDanmakuColor(packet.colorIndex))
            .u8(normalizeDanmakuMode(packet.danmakuMode))
            .u16(bytes.length)
            .raw(bytes);
          if (hasMeta) {
            writer.u8(nameBytes ? nameBytes.length : 0);
            if (nameBytes) writer.raw(nameBytes);
            writer.u8(packet.senderSpecies === 'horse' ? 1 : 0);
          }
          return writer.finish();
        }

        export function decodeChatBroadcast(data: Uint8Array): ChatPacket {
          const reader = new ByteReader(data);
          if (reader.u8() !== OpCode.S2C_CHAT_BROADCAST) throw new Error('not a chat packet');
          const entityId = reader.u16();
          const msgId = reader.u16();
          const colorIndex = normalizeDanmakuColor(reader.u8());
          const danmakuMode = normalizeDanmakuMode(reader.u8());
          const length = reader.u16();
          const text = reader.utf8(length);
          const packet: ChatPacket = { entityId, msgId, colorIndex, danmakuMode, text };
          if (reader.remaining >= 1) {
            const nameLen = reader.u8();
            if (nameLen <= reader.remaining) {
              if (nameLen > 0) packet.senderName = truncateName(reader.utf8(nameLen));
              if (reader.remaining >= 1) {
                packet.senderSpecies = reader.u8() === 1 ? 'horse' : 'cow';
              }
            }
          }
          return packet;
        }

        export function encodeChatSend(packet: ChatSendPacket): Uint8Array {
          const bytes = textEncoder.encode(packet.text);
          const writer = new ByteWriter(CHAT_SEND_FIXED_BYTES + bytes.length);
          writer
            .u8(OpCode.C2S_CHAT)
            .u8(normalizeDanmakuColor(packet.colorIndex))
            .u8(normalizeDanmakuMode(packet.danmakuMode))
            .u16(bytes.length)
            .raw(bytes);
          return writer.finish();
        }

        export function decodeChatSend(data: Uint8Array): ChatSendPacket {
          const reader = new ByteReader(data);
          if (reader.u8() !== OpCode.C2S_CHAT) throw new Error('not a chat send packet');
          const colorIndex = normalizeDanmakuColor(reader.u8());
          const danmakuMode = normalizeDanmakuMode(reader.u8());
          const length = reader.u16();
          return { colorIndex, danmakuMode, text: reader.utf8(length) };
        }

        /**
         * 会话续算段是否要写：0 表示「新的一次进园」，一个字节都不写。
         * 旧客户端永远不写这一段，旧服务端也不会读到它（段追加在最后）。
         */
        function hasSessionCarry(sessionSec: number | undefined): sessionSec is number {
          return typeof sessionSec === 'number' && Number.isFinite(sessionSec) && sessionSec >= 1;
        }

export function encodeHello(
  name: string,
  appearance: CharacterAppearance,
  resume?: ResumeState,
  status?: string,
  _legacySyncFormat?: number,
  career?: CareerSummary,
  sessionSec?: number,
  deviceId?: string,
): Uint8Array {
  const nameBytes = textEncoder.encode(truncateName(name));
  const statusBytes = textEncoder.encode(truncateStatus(status));
  const statusSize = statusBytes.length > 0 ? 2 + statusBytes.length : 0;
  const carry = hasSessionCarry(sessionSec);
  const deviceBytes = deviceIdToBytes(deviceId);
  const writer = new ByteWriter(
    2 +
    nameBytes.length +
    APPEARANCE_BYTES +
    (resume ? RESUME_BYTES : 0) +
    statusSize +
    (career ? CAREER_SEGMENT_MAX_BYTES : 0) +
    (carry ? SESSION_EXTENSION_BYTES : 0) +
    (deviceBytes ? DEVICE_EXTENSION_BYTES : 0),
  );
  writer.u8(OpCode.C2S_HELLO).u8(nameBytes.length).raw(nameBytes).raw(encodeAppearance(appearance));
  if (resume) {
    writer
      .u8(RESUME_VERSION)
      .u16(quantizeCoord(resume.x))
      .u16(quantizeCoord(resume.y))
      .u8(packState(resume.direction, resume.pose, false))
      .u16(resume.seatId);
  }
  if (statusBytes.length > 0) {
    writer.u8(STATUS_EXTENSION_MAGIC).u8(statusBytes.length).raw(statusBytes);
  }
          // 考勤摘要永远追加在最后：旧服务端读完能力段就停止，天然忽略
          writeCareerSegment(writer, career);
          // 会话续算段排在最后：旧服务端读完 career 段就停，看不到这 5 字节
          if (carry) writer.u8(SESSION_EXTENSION_MAGIC).u32(Math.floor(sessionSec));
          // 设备号段再排在会话段之后：旧服务端读到 0xf8 也只会忽略尾字节
          if (deviceBytes) writer.u8(DEVICE_EXTENSION_MAGIC).raw(deviceBytes);
          return writer.finish();
        }

        export function decodeHello(data: Uint8Array): {
          name: string;
          appearance: CharacterAppearance;
          resume?: ResumeState;
          /** 常驻状态；空串表示没设置（旧客户端整段缺席时同样是空串） */
          status: string;
          /** 考勤摘要；旧客户端整段缺席时为 undefined */
          career?: CareerSummary;
          /** 断线前已在线秒数；旧客户端整段缺席时为 0（按新一次进园处理） */
          sessionSec: number;
          /** 匿名设备号；段缺席时为空串 */
          deviceId: string;
        } {
          const reader = new ByteReader(data);
          if (reader.u8() !== OpCode.C2S_HELLO) throw new Error('not a hello packet');
          const nameLength = reader.u8();
          const name = truncateName(reader.utf8(nameLength));
          const appearance = decodeAppearance(data, reader.offset);
          reader.offset += APPEARANCE_BYTES;

          let resume: ResumeState | undefined;
          // 状态 / 能力 / 考勤摘要段的魔数都不是 resume 版本号：先排除，免得把尾部读成落点
          if (
            reader.remaining >= RESUME_BYTES &&
            data[reader.offset] !== STATUS_EXTENSION_MAGIC &&
            data[reader.offset] !== SYNC_CAPABILITY_MAGIC &&
            data[reader.offset] !== CAREER_EXTENSION_MAGIC &&
            data[reader.offset] !== SESSION_EXTENSION_MAGIC &&
            data[reader.offset] !== DEVICE_EXTENSION_MAGIC
          ) {
            const version = reader.u8();
            const x = reader.u16();
            const y = reader.u16();
            const state = reader.u8();
            const seatId = reader.u16();
            // 未来客户端可能写入新字段：版本不认识就整段丢弃，出生逻辑回落到随机点，
            // 但后面的状态段与能力段仍要照常解析，不能提前 return。
            if (version === RESUME_VERSION) {
              const unpacked = unpackState(state);
              resume = {
                x: dequantizeCoord(x),
                y: dequantizeCoord(y),
                direction: unpacked.direction,
                pose: unpacked.pose,
                seatId,
              };
            }
          }

          let status = '';
          if (reader.remaining >= 2 && data[reader.offset] === STATUS_EXTENSION_MAGIC) {
            reader.u8();
            const statusLength = reader.u8();
            status = statusLength <= reader.remaining ? truncateStatus(reader.utf8(statusLength)) : '';
          }

          // 若旧客户端仍携带 2 字节能力段（0xfd），安全跳过以免后续尾段错位
          if (reader.remaining >= 2 && data[reader.offset] === SYNC_CAPABILITY_MAGIC) {
            reader.u8();
            reader.u8();
          }
          const careerAt = reader.offset;
          const career = readCareerSegment(data, careerAt);
          const sessionAt = careerAt + careerSegmentSizeAt(data, careerAt);
          const sessionSec = readSessionSegment(data, sessionAt);
          // 设备号段排在会话段之后：会话段缺席时也从同一位置开始窥视
          const deviceAt = sessionAt + sessionSegmentSizeAt(data, sessionAt);
          const deviceId = readDeviceSegment(data, deviceAt);
          const hello: {
            name: string;
            appearance: CharacterAppearance;
            resume?: ResumeState;
            status: string;
            career?: CareerSummary;
            sessionSec: number;
            deviceId: string;
          } = { name, appearance, resume, status, sessionSec, deviceId };
        if (career) hello.career = career;
        return hello;
      }

      /** HELLO 尾段：`[0xfa][sec u32]`；缺席或截断一律回落到 0，不读包外字节。 */
      function readSessionSegment(data: Uint8Array, offset: number): number {
        if (data.length - offset < SESSION_EXTENSION_BYTES || data[offset] !== SESSION_EXTENSION_MAGIC) {
          return 0;
        }
        return (
          (data[offset + 1]! | (data[offset + 2]! << 8) | (data[offset + 3]! << 16) | (data[offset + 4]! << 24)) >>>
          0
        );
      }

      /** 会话段真实占用的字节数：魔数与长度缺一都按「无此段」处理，后面的设备段才不会错位 */
      function sessionSegmentSizeAt(data: Uint8Array, offset: number): number {
        if (data.length - offset < SESSION_EXTENSION_BYTES || data[offset] !== SESSION_EXTENSION_MAGIC) {
          return 0;
        }
        return SESSION_EXTENSION_BYTES;
      }

      /** HELLO 尾段：`[0xf8][deviceId 8B]`；缺席、截断或字节不足一律回落到空串（匿名新设备）。 */
      function readDeviceSegment(data: Uint8Array, offset: number): string {
        if (data.length - offset < DEVICE_EXTENSION_BYTES || data[offset] !== DEVICE_EXTENSION_MAGIC) {
          return '';
        }
        return bytesToDeviceId(data.subarray(offset + 1, offset + DEVICE_EXTENSION_BYTES)) ?? '';
      }

export function encodeWelcomeInto(writer: ByteWriter, packet: WelcomePacket): void {
  writer
    .u8(OpCode.S2C_WELCOME)
    .u16(packet.entityId)
    .u32(packet.tick)
    .u16(packet.x)
    .u16(packet.y)
    .u8(packet.state ?? 0);
  const sessionSec = packet.sessionSec;
  if (typeof sessionSec === 'number' && Number.isFinite(sessionSec) && sessionSec >= 1) {
    writer.u8(WELCOME_SESSION_MAGIC).u32(Math.floor(sessionSec));
  }
  if (packet.vip) {
    writer.u8(WELCOME_VIP_MAGIC).u8(1);
  }
}

        export function encodeWelcome(packet: WelcomePacket): Uint8Array {
          const writer = new ByteWriter(20);
          encodeWelcomeInto(writer, packet);
          return writer.finish();
        }

        export function decodeWelcome(data: Uint8Array): WelcomePacket {
          const reader = new ByteReader(data);
          if (reader.u8() !== OpCode.S2C_WELCOME) throw new Error('not a welcome packet');
          const entityId = reader.u16();
          const tick = reader.u32();
          const x = reader.u16();
          const y = reader.u16();
          // 旧服务端的 11 字节包没有 state：按 Idle + Down 处理，不让入场流程直接失败
          const state = reader.remaining >= 1 ? reader.u8() : 0;
          const packet: WelcomePacket = { entityId, tick, x, y, state };
          // 旧格式不写这一段：包体与旧服务端逐字节相同，消费方的对象形状也不变。
          // 必须先窥视再消费：会话段（0xf9）就排在它后面，旧写法 `u8()` 会把魔数吃掉。
          // 兼容跳过历史格式字节（1），再窥视会话续算段（0xf9）
          if (reader.remaining >= 1 && data[reader.offset] === 1) {
            reader.u8();
          }
          if (reader.remaining >= WELCOME_SESSION_BYTES && data[reader.offset] === WELCOME_SESSION_MAGIC) {
            reader.u8();
            const sessionSec = reader.u32();
            if (sessionSec > 0) packet.sessionSec = sessionSec;
          }
          if (reader.remaining >= WELCOME_VIP_BYTES && data[reader.offset] === WELCOME_VIP_MAGIC) {
            reader.u8();
            const flags = reader.u8();
            packet.vip = (flags & 1) !== 0;
          }
          return packet;
        }

          export function encodeAction(entityId: number, action: number): Uint8Array {
            const writer = new ByteWriter(4);
            writer.u8(OpCode.C2S_ACTION).u16(entityId).u8(action);
            return writer.finish();
          }

          export function decodeAction(data: Uint8Array): { entityId: number; action: number } {
            const reader = new ByteReader(data);
            if (reader.u8() !== OpCode.C2S_ACTION) throw new Error('not an action packet');
            return { entityId: reader.u16(), action: reader.u8() };
          }

          /** 座位变动：occupant = 0 表示空出；一包可以带多条，入场时服务端一次性下发全量占用 */
          export interface SeatStateEntry {
            seatId: number;
            occupant: number;
          }

          export function encodeSeatStateInto(writer: ByteWriter, entries: readonly SeatStateEntry[]): void {
            writer.u8(OpCode.S2C_SEAT_STATE).u16(entries.length);
            for (const entry of entries) writer.u16(entry.seatId).u16(entry.occupant);
          }

          export function encodeSeatState(entries: readonly SeatStateEntry[]): Uint8Array {
            const writer = new ByteWriter(3 + entries.length * 4);
            writer.u8(OpCode.S2C_SEAT_STATE).u16(entries.length);
            for (const entry of entries) writer.u16(entry.seatId).u16(entry.occupant);
            encodeSeatStateInto(writer, entries);
            return writer.finish();
          }

          export function decodeSeatState(data: Uint8Array): SeatStateEntry[] {
            const reader = new ByteReader(data);
            if (reader.u8() !== OpCode.S2C_SEAT_STATE) throw new Error('not a seat state packet');
            const count = reader.u16();
            if (reader.remaining !== count * 4) {
              throw new Error(`seat state payload mismatch: ${reader.remaining} vs ${count * 4}`);
            }
            const entries: SeatStateEntry[] = new Array(count);
            for (let i = 0; i < count; i += 1) {
              entries[i] = { seatId: reader.u16(), occupant: reader.u16() };
            }
            return entries;
          }

          export function encodePing(timestamp: number): Uint8Array {
            const writer = new ByteWriter(5);
            writer.u8(OpCode.C2S_PING).u32(timestamp);
            return writer.finish();
          }

          /** 服务器时钟样本：秒级 epoch + 园区时区偏移（分钟，东八区 = 480） */
          export interface ServerClockStamp {
            serverSec: number;
            tzOffsetMin: number;
          }

          /**
           * PONG = `[op][timestamp u32]`，可选尾段 `[serverSec u32][tzOffsetMin i16]`。
           *
           * 时钟段不新增 opcode：心跳本身就是 1Hz，客户端拿到的每个 pong 都是一次对时样本。
           * 没有这一段（旧服务端）时包体与旧版逐字节相同，旧客户端读完 timestamp 就停。
           */
export function encodePongInto(writer: ByteWriter, timestamp: number, clock?: ServerClockStamp): void {
              writer.u8(OpCode.S2C_PONG).u32(timestamp);
              if (clock) {
                const sec = Math.max(0, Math.floor(clock.serverSec)) >>> 0;
                // i16 用补码写：ByteWriter 只有 u16，负偏移要手动加回 65536 再落字节
                const minutes = Math.max(-32_768, Math.min(32_767, Math.floor(clock.tzOffsetMin)));
                writer.u32(sec).u16(minutes < 0 ? minutes + 0x1_0000 : minutes);
              }
            }

            export function encodePong(timestamp: number, clock?: ServerClockStamp): Uint8Array {
              const writer = new ByteWriter(clock ? 5 + PONG_CLOCK_BYTES : 5);
              encodePongInto(writer, timestamp, clock);
              return writer.finish();
            }

            export function decodePing(data: Uint8Array): number {
              const reader = new ByteReader(data);
              if (reader.u8() !== OpCode.C2S_PING) throw new Error('not a ping packet');
              return reader.u32();
            }

            export function decodePong(data: Uint8Array): number {
              const reader = new ByteReader(data);
              if (reader.u8() !== OpCode.S2C_PONG) throw new Error('not a pong packet');
              return reader.u32();
            }

            /**
             * 读 PONG 的时钟尾段；旧服务端的 5 字节包返回 undefined（调用方按「未对时」处理）。
             * `timestamp` 仍按 `decodePong` 的口径读出来，避免调用方解两次包。
             */
            export function decodePongClock(data: Uint8Array): (ServerClockStamp & { timestamp: number }) | undefined {
              if (data.length < 5 + PONG_CLOCK_BYTES || data[0] !== OpCode.S2C_PONG) return undefined;
              const timestamp =
                (data[1]! | (data[2]! << 8) | (data[3]! << 16) | (data[4]! << 24)) >>> 0;
              const serverSec = (data[5]! | (data[6]! << 8) | (data[7]! << 16) | (data[8]! << 24)) >>> 0;
              const rawTz = data[9]! | (data[10]! << 8);
              const tzOffsetMin = rawTz > 0x7fff ? rawTz - 0x1_0000 : rawTz;
              return { timestamp, serverSec, tzOffsetMin };
            }

            export function encodeSetAppearance(appearance: CharacterAppearance): Uint8Array {
              const writer = new ByteWriter(1 + APPEARANCE_BYTES);
              writer.u8(OpCode.C2S_SET_APPEARANCE).raw(encodeAppearance(appearance));
              return writer.finish();
            }

            export function decodeSetAppearance(data: Uint8Array): CharacterAppearance {
              const reader = new ByteReader(data);
              if (reader.u8() !== OpCode.C2S_SET_APPEARANCE) throw new Error('not an appearance packet');
              return decodeAppearance(data, reader.offset);
            }

            /** 设置状态：`[op][len u16][utf8]`；空串即清除，服务端按同一把尺子再钳一次 */
            export function encodeSetStatus(status: string): Uint8Array {
              const bytes = textEncoder.encode(truncateStatus(status));
              const writer = new ByteWriter(3 + bytes.length);
              writer.u8(OpCode.C2S_SET_STATUS).u16(bytes.length).raw(bytes);
              return writer.finish();
            }

            export function decodeSetStatus(data: Uint8Array): string {
              const reader = new ByteReader(data);
              if (reader.u8() !== OpCode.C2S_SET_STATUS) throw new Error('not a set status packet');
              const length = reader.u16();
              // 长度字段超出实际负载说明包被截断或伪造：按「清除」处理，绝不越过缓冲
              return length <= reader.remaining ? truncateStatus(reader.utf8(length)) : '';
            }

            export function encodeStatusBroadcastInto(writer: ByteWriter, entityId: number, status: string): void {
              writer.u8(OpCode.S2C_STATUS).u16(entityId).utf8WithU16(truncateStatus(status));
            }

            export function encodeStatusBroadcast(entityId: number, status: string): Uint8Array {
              const bytes = textEncoder.encode(truncateStatus(status));
              const writer = new ByteWriter(5 + bytes.length);
              writer.u8(OpCode.S2C_STATUS).u16(entityId).u16(bytes.length).raw(bytes);
              return writer.finish();
            }

            export function decodeStatusBroadcast(data: Uint8Array): { entityId: number; status: string } {
              const reader = new ByteReader(data);
              if (reader.u8() !== OpCode.S2C_STATUS) throw new Error('not a status broadcast');
              const entityId = reader.u16();
              const length = reader.u16();
              return { entityId, status: length <= reader.remaining ? truncateStatus(reader.utf8(length)) : '' };
            }

            /** 上报正在听：`[op][len u16][utf8]`；空串即停止，服务端按同一把尺子再钳一次 */
            export function encodeSetMusic(music: string): Uint8Array {
              const bytes = textEncoder.encode(truncateMusic(music));
              const writer = new ByteWriter(3 + bytes.length);
              writer.u8(OpCode.C2S_SET_MUSIC).u16(bytes.length).raw(bytes);
              return writer.finish();
            }

            export function decodeSetMusic(data: Uint8Array): string {
              const reader = new ByteReader(data);
              if (reader.u8() !== OpCode.C2S_SET_MUSIC) throw new Error('not a set music packet');
              const length = reader.u16();
              // 长度字段超出实际负载说明包被截断或伪造：按「停止」处理，绝不越过缓冲
              return length <= reader.remaining ? truncateMusic(reader.utf8(length)) : '';
            }

            export function encodeMusicBroadcastInto(writer: ByteWriter, entityId: number, music: string): void {
              writer.u8(OpCode.S2C_MUSIC).u16(entityId).utf8WithU16(truncateMusic(music));
            }

            export function encodeMusicBroadcast(entityId: number, music: string): Uint8Array {
              const bytes = textEncoder.encode(truncateMusic(music));
              const writer = new ByteWriter(5 + bytes.length);
              writer.u8(OpCode.S2C_MUSIC).u16(entityId).u16(bytes.length).raw(bytes);
              return writer.finish();
            }

            export function decodeMusicBroadcast(data: Uint8Array): { entityId: number; music: string } {
              const reader = new ByteReader(data);
              if (reader.u8() !== OpCode.S2C_MUSIC) throw new Error('not a music broadcast');
              const entityId = reader.u16();
              const length = reader.u16();
              return { entityId, music: length <= reader.remaining ? truncateMusic(reader.utf8(length)) : '' };
            }

            /**
             * 改工牌名：`[op][len u16][utf8]`，与状态包同构。
             *
             * 空名是合法输入（表单会拦，但伪造包可能发来），服务端据此保留原名而不是改名成空。
             * 上限与入场同一把尺子（16 字符 / 48 字节），超长部分直接丢。
             */
            export function encodeSetName(name: string): Uint8Array {
              // 空名不进包：`truncateName('')` 会换成兜底工牌名，那等于「改名成默认名」，
              // 服务端收到的空串才表示「这次不改名」。
              const bytes = textEncoder.encode(name.trim().length > 0 ? truncateName(name) : '');
              const writer = new ByteWriter(3 + bytes.length);
              writer.u8(OpCode.C2S_SET_NAME).u16(bytes.length).raw(bytes);
              return writer.finish();
            }

            export function decodeSetName(data: Uint8Array): string {
              const reader = new ByteReader(data);
              if (reader.u8() !== OpCode.C2S_SET_NAME) throw new Error('not a set name packet');
              const length = reader.u16();
              // 空名与越界长度都按「不改名」处理：绝不能交给 `truncateName`，
              // 它会把空串换成兜底工牌名，等于替玩家改成了默认名。
              if (length === 0 || length > reader.remaining) return '';
              return truncateName(reader.utf8(length));
            }

            export function encodeNameBroadcastInto(writer: ByteWriter, entityId: number, name: string): void {
              writer
                .u8(OpCode.S2C_NAME)
                .u16(entityId)
                .utf8WithU16(name.trim().length > 0 ? truncateName(name) : '');
            }

            export function encodeNameBroadcast(entityId: number, name: string): Uint8Array {
              // 与 `encodeSetName` 同理：空名必须编码成零长度，不能借 `truncateName` 变成兜底名
              const bytes = textEncoder.encode(name.trim().length > 0 ? truncateName(name) : '');
              const writer = new ByteWriter(5 + bytes.length);
              writer.u8(OpCode.S2C_NAME).u16(entityId).u16(bytes.length).raw(bytes);
              return writer.finish();
            }

            export function decodeNameBroadcast(data: Uint8Array): { entityId: number; name: string } {
              const reader = new ByteReader(data);
              if (reader.u8() !== OpCode.S2C_NAME) throw new Error('not a name broadcast');
              const entityId = reader.u16();
              const length = reader.u16();
              // 空名对客户端没有意义：返回空串让调用方保留旧名字。
              // 不能走 `truncateName`——它会把空串换成兜底名，于是整片园区都叫「无名牛马」。
              if (length === 0 || length > reader.remaining) return { entityId, name: '' };
              return { entityId, name: truncateName(reader.utf8(length)) };
            }

            /**
             * 系统提示包：文案由发送方套好模板，客户端只按 `kind` 选样式。
             * 文本仍走 `truncateChat` 收口，防止模板里塞进超长名字把包撑大。
             */
            export function encodeSystemNoticeInto(writer: ByteWriter, packet: SystemNoticePacket): void {
              writer
                .u8(OpCode.S2C_SYSTEM_NOTICE)
                .u8(packet.kind)
                .u16(packet.entityId)
                .utf8WithU16(truncateChat(packet.text));
            }

            export function encodeSystemNotice(packet: SystemNoticePacket): Uint8Array {
              const bytes = textEncoder.encode(truncateChat(packet.text));
              const writer = new ByteWriter(7 + bytes.length);
              writer.u8(OpCode.S2C_SYSTEM_NOTICE).u8(packet.kind).u16(packet.entityId).u16(bytes.length).raw(bytes);
              return writer.finish();
            }

            export function decodeSystemNotice(data: Uint8Array): SystemNoticePacket {
              const reader = new ByteReader(data);
              if (reader.u8() !== OpCode.S2C_SYSTEM_NOTICE) throw new Error('not a system notice packet');
              const kind = reader.u8();
              const entityId = reader.u16();
              const length = reader.u16();
              // 长度字段超出实际负载说明包被截断或伪造：按空串处理，绝不越过缓冲
              return { kind, entityId, text: length <= reader.remaining ? reader.utf8(length) : '' };
            }

            /**
             * 全园区交互播报：`[op][kind u8][actorId u16][x u16][y u16][len u8][utf8]`。
             *
             * 文案在服务端已套好模板，客户端不做二次拼装；`len` 只是单字节，
             * 超出部分由 `ACTIVITY_TEXT_MAX` 截断，绝不把包撑大。
             */
            export function encodeActivityInto(writer: ByteWriter, packet: ActivityPacket): void {
              writer
                .u8(OpCode.S2C_ACTIVITY)
                .u8(packet.kind)
                .u16(packet.actorId)
                .u16(quantizeCoord(packet.x))
                .u16(quantizeCoord(packet.y))
                .utf8WithU8(truncateActivityText(packet.text));
            }

            export function encodeActivity(packet: ActivityPacket): Uint8Array {
              const bytes = textEncoder.encode(truncateActivityText(packet.text));
              const writer = new ByteWriter(ACTIVITY_PACKET_BYTES + bytes.length);
              writer
                .u8(OpCode.S2C_ACTIVITY)
                .u8(packet.kind)
                .u16(packet.actorId)
                .u16(quantizeCoord(packet.x))
                .u16(quantizeCoord(packet.y))
                .u8(bytes.length)
                .raw(bytes);
              return writer.finish();
            }

            export function decodeActivity(data: Uint8Array): ActivityPacket {
              if (data.byteLength < ACTIVITY_PACKET_BYTES) {
                throw new Error(`activity packet must be at least ${ACTIVITY_PACKET_BYTES} bytes`);
              }
              const reader = new ByteReader(data);
              if (reader.u8() !== OpCode.S2C_ACTIVITY) throw new Error('not an activity packet');
              const kind = reader.u8();
              const actorId = reader.u16();
              const x = dequantizeCoord(reader.u16());
              const y = dequantizeCoord(reader.u16());
              const length = reader.u8();
              // 长度字段超出剩余字节说明包被截断：按空文案处理，调用方直接跳过这一条
              return { kind, actorId, x, y, text: length <= reader.remaining ? reader.utf8(length) : '' };
            }

            /** 客户端上报本机私有互动：`[op][kind u8][sub u8]`，3 字节定长 */
            export function encodeActivityReport(packet: ActivityReportPacket): Uint8Array {
              const writer = new ByteWriter(ACTIVITY_REPORT_BYTES);
              writer.u8(OpCode.C2S_ACTIVITY).u8(packet.kind).u8(packet.sub);
              return writer.finish();
            }

            export function decodeActivityReport(data: Uint8Array): ActivityReportPacket {
              if (data.byteLength !== ACTIVITY_REPORT_BYTES) {
                throw new Error(`activity report must be ${ACTIVITY_REPORT_BYTES} bytes, got ${data.byteLength}`);
              }
              const reader = new ByteReader(data);
              if (reader.u8() !== OpCode.C2S_ACTIVITY) throw new Error('not an activity report');
              return { kind: reader.u8(), sub: reader.u8() };
            }

            /**
             * 播报文案的收口：`len` 是 u8，卡的是 UTF-8 字节而不是字数。
             *
             * 中文一字三字节，按字截断会在 85 字后才溢出，但 1 字节长度字段在 256 字节
             * 就翻车；这里逐字累加编码长度，超预算即停，绝不写出发不出去的长度。
             */
            function truncateActivityText(text: string): string {
              const trimmed = text.trim();
              let budget = 0;
              let out = '';
              for (const char of Array.from(trimmed)) {
                const size = textEncoder.encode(char).length;
                if (budget + size > ACTIVITY_TEXT_MAX_BYTES) break;
                budget += size;
                out += char;
              }
              return out;
            }

            export function encodeAppearanceBroadcastInto(
              writer: ByteWriter,
              entityId: number,
              appearance: CharacterAppearance,
            ): void {
              writer.u8(OpCode.S2C_APPEARANCE).u16(entityId).raw(encodeAppearance(appearance));
            }

            export function encodeAppearanceBroadcast(entityId: number, appearance: CharacterAppearance): Uint8Array {
              const writer = new ByteWriter(3 + APPEARANCE_BYTES);
              writer.u8(OpCode.S2C_APPEARANCE).u16(entityId).raw(encodeAppearance(appearance));
              encodeAppearanceBroadcastInto(writer, entityId, appearance);
              return writer.finish();
            }

            export function decodeAppearanceBroadcast(data: Uint8Array): { entityId: number; appearance: CharacterAppearance } {
              const reader = new ByteReader(data);
              if (reader.u8() !== OpCode.S2C_APPEARANCE) throw new Error('not an appearance broadcast');
              const entityId = reader.u16();
              return { entityId, appearance: decodeAppearance(data, reader.offset) };
            }

            /** 水位千分比：越界输入不能把仪表打歪，统一钳到 0..1000 */
            function clampPermille(value: number): number {
              if (!Number.isFinite(value)) return 0;
              return Math.min(1000, Math.max(0, Math.round(value)));
            }

            /** 16 字节排队快照，服务端每秒每人一条 */
export function encodeQueueStatusInto(writer: ByteWriter, packet: QueueStatusPacket): void {
                writer
                  .u8(OpCode.S2C_QUEUE_STATUS)
                  .u32(packet.ticket)
                  .u16(packet.position)
                  .u16(packet.length)
                  .u16(packet.etaSec)
                  .u16(packet.capacity)
                  .u8(packet.dominant)
                  .u16(clampPermille(packet.utilizationPermille));
              }

              export function encodeQueueStatus(packet: QueueStatusPacket): Uint8Array {
                const writer = new ByteWriter(QUEUE_STATUS_BYTES);
                encodeQueueStatusInto(writer, packet);
                return writer.finish();
              }

              export function decodeQueueStatus(data: Uint8Array): QueueStatusPacket {
                if (data.byteLength !== QUEUE_STATUS_BYTES) {
                  throw new Error(`queue status must be ${QUEUE_STATUS_BYTES} bytes, got ${data.byteLength}`);
                }
                const reader = new ByteReader(data);
                if (reader.u8() !== OpCode.S2C_QUEUE_STATUS) throw new Error('not a queue status packet');
                const ticket = reader.u32();
                const position = reader.u16();
                const length = reader.u16();
                const etaSec = reader.u16();
                const capacity = reader.u16();
                const dominant = reader.u8() as LimitKind;
                return { ticket, position, length, etaSec, capacity, dominant, utilizationPermille: reader.u16() };
              }

              /** 2 字节拒绝包：只区分「队列满」与「等待超时」 */
              export function encodeQueueRejectedInto(writer: ByteWriter, reason: number): void {
                writer.u8(OpCode.S2C_QUEUE_REJECTED).u8(reason);
              }

              export function encodeQueueRejected(reason: number): Uint8Array {
                const writer = new ByteWriter(QUEUE_REJECT_BYTES);
                writer.u8(OpCode.S2C_QUEUE_REJECTED).u8(reason);
                encodeQueueRejectedInto(writer, reason);
                return writer.finish();
              }

              /**
               * 聊天被拦下的回执：2 字节，只带原因，不回传原文。
               * 政治类命中与限速都走这条包——客户端据此在输入框下方给一句解释。
               */
              export function encodeChatRejectedInto(writer: ByteWriter, reason: number): void {
                writer.u8(OpCode.S2C_CHAT_REJECTED).u8(reason);
              }

              export function encodeChatRejected(reason: number): Uint8Array {
                const writer = new ByteWriter(CHAT_REJECT_BYTES);
                writer.u8(OpCode.S2C_CHAT_REJECTED).u8(reason);
                encodeChatRejectedInto(writer, reason);
                return writer.finish();
              }

              export function decodeChatRejected(data: Uint8Array): { reason: number } {
                if (data.byteLength !== CHAT_REJECT_BYTES) {
                  throw new Error(`chat rejected must be ${CHAT_REJECT_BYTES} bytes, got ${data.byteLength}`);
                }
                const reader = new ByteReader(data);
                if (reader.u8() !== OpCode.S2C_CHAT_REJECTED) throw new Error('not a chat rejected packet');
                // 原样返回：新服务端可能新增原因，客户端按「未知原因」给通用文案，不硬编码降级
                return { reason: reader.u8() };
              }

              /**
               * 历史页：`[op][flags u8][count u8]` + count × `[msgId u16][entityId u16][ageSec u32][name u8+bytes][text u16+bytes]`。
               *
               * 一页一包：累计到 `CHAT_HISTORY_PACKET_BUDGET` 就不再追加。
               * 被预算截断时由编码器自己把 `HasMore` 置真——只靠调用方判断的话，
               * 「这页没装完」会静默变成「没有更早的消息了」，用户再也翻不上去。
               */
export function encodeChatHistoryInto(writer: ByteWriter, packet: ChatHistoryPacket): void {
  const baseOffset = writer.offset;
  writer.u8(OpCode.S2C_CHAT_HISTORY).u8(packet.flags).u8(0);
  let count = 0;
  let truncated = false;
  for (const entry of packet.entries) {
    const name = textEncoder.encode(truncateName(entry.name));
    const text = textEncoder.encode(truncateChat(entry.text));
    if (writer.offset - baseOffset + 11 + name.length + text.length > CHAT_HISTORY_PACKET_BUDGET) {
      truncated = true;
      break;
    }
    writer
      .u16(entry.msgId)
      .u16(entry.entityId)
      .u32(Math.max(0, Math.floor(entry.ageSec)))
      .u8(name.length)
      .raw(name)
      .u16(text.length)
      .raw(text);
    count += 1;
  }
  writer.patchU8(baseOffset + 2, count);
  if (truncated) writer.patchU8(baseOffset + 1, packet.flags | CHAT_HISTORY_FLAG.HasMore);
}

                  export function encodeChatHistory(packet: ChatHistoryPacket): Uint8Array {
                    const writer = new ByteWriter(64);
                    encodeChatHistoryInto(writer, packet);
                    return writer.finish();
                  }

                  export function decodeChatHistory(data: Uint8Array): ChatHistoryPacket {
                    const reader = new ByteReader(data);
                    if (reader.u8() !== OpCode.S2C_CHAT_HISTORY) throw new Error('not a chat history packet');
                    const flags = reader.u8();
                    const count = reader.u8();
                    const entries: ChatHistoryEntry[] = [];
                    for (let i = 0; i < count; i += 1) {
                      // 定长头 9 字节都不够，说明包被截断：保留已解析的前缀，绝不在缓冲外取值
                      if (reader.remaining < 9) break;
                      const msgId = reader.u16();
                      const entityId = reader.u16();
                      const ageSec = reader.u32();
                      const nameLength = reader.u8();
                      if (nameLength > reader.remaining) break;
                      const name = reader.utf8(nameLength);
                      if (reader.remaining < 2) {
                        entries.push({ msgId, entityId, ageSec, name, text: '' });
                        break;
                      }
                      const textLength = reader.u16();
                      // 长度字段越界：按空串处理并停下（与系统提示包同口径）
                      if (textLength > reader.remaining) {
                        entries.push({ msgId, entityId, ageSec, name, text: '' });
                        break;
                      }
                      entries.push({ msgId, entityId, ageSec, name, text: reader.utf8(textLength) });
                    }
                    return { flags, entries };
                  }

                  export function encodeChatHistoryRequest(request: ChatHistoryRequest): Uint8Array {
                    const writer = new ByteWriter(4);
                    writer.u8(OpCode.C2S_CHAT_HISTORY).u16(Math.max(0, request.beforeMsgId)).u8(request.limit);
                    return writer.finish();
                  }

                  export function decodeChatHistoryRequest(data: Uint8Array): ChatHistoryRequest {
                    if (data.byteLength < 4) {
                      throw new Error(`chat history request must be 4 bytes, got ${data.byteLength}`);
                    }
                    const reader = new ByteReader(data);
                    if (reader.u8() !== OpCode.C2S_CHAT_HISTORY) throw new Error('not a chat history request');
                    // 页长由服务端钳制：下行预算是服务端的，不由调用方改大
                    return { beforeMsgId: reader.u16(), limit: Math.min(reader.u8(), CHAT_HISTORY_MAX_PAGE) };
                  }

                  export function decodeQueueRejected(data: Uint8Array): QueueRejectedPacket {
                    if (data.byteLength !== QUEUE_REJECT_BYTES) {
                      throw new Error(`queue rejected must be ${QUEUE_REJECT_BYTES} bytes, got ${data.byteLength}`);
                    }
                    const reader = new ByteReader(data);
                    if (reader.u8() !== OpCode.S2C_QUEUE_REJECTED) throw new Error('not a queue rejected packet');
                    // 未知 reason 一律降级为「队列已满」：客户端只认这两种，不能因为新枚举值卡死
                    const reason =
                      reader.u8() === QUEUE_REJECT_REASON.WaitTimeout
                        ? QUEUE_REJECT_REASON.WaitTimeout
                        : QUEUE_REJECT_REASON.QueueFull;
                    return { reason };
                  }

                  // ---------------------------------------------------------------------------
                  /** 玩家特效：`[op][effect u8][sourceId u16][targetId u16][extraId u16][durationMs u16][flags u8]` */
export function encodePlayerEffectInto(writer: ByteWriter, packet: PlayerEffectPacket): void {
  let flags = 0;
  if (packet.isTarget) flags |= PLAYER_EFFECT_FLAG_SELF;
  if (packet.blocked) flags |= PLAYER_EFFECT_FLAG_BLOCKED;
                      writer
                        .u8(OpCode.S2C_PLAYER_EFFECT)
                        .u8(packet.effect & 0xff)
                        .u16(Math.max(0, packet.sourceId) & 0xffff)
                        .u16(Math.max(0, packet.targetId) & 0xffff)
                        .u16(Math.max(0, packet.extraId) & 0xffff)
                        .u16(Math.max(0, Math.min(0xffff, Math.round(packet.durationMs))) & 0xffff)
                        .u8(flags);
                    }

                    export function encodePlayerEffect(packet: PlayerEffectPacket): Uint8Array {
                      const writer = new ByteWriter(11);
                      encodePlayerEffectInto(writer, packet);
                      return writer.finish();
                    }

                    export function decodePlayerEffect(data: Uint8Array): PlayerEffectPacket {
                      const reader = new ByteReader(data);
                      if (reader.u8() !== OpCode.S2C_PLAYER_EFFECT) throw new Error('not a player effect packet');
                      const effect = reader.u8();
                      const sourceId = reader.u16();
                      const targetId = reader.u16();
                      const extraId = reader.u16();
                      const durationMs = reader.u16();
                      const flags = reader.u8();
                      return {
                        effect,
                        sourceId,
                        targetId,
                        extraId,
                        durationMs,
                        isTarget: (flags & PLAYER_EFFECT_FLAG_SELF) !== 0,
                        blocked: (flags & PLAYER_EFFECT_FLAG_BLOCKED) !== 0,
                      };
                    }

                      export function encodeFallEventInto(writer: ByteWriter, pkt: FallEventPacket): void {
                        writer
                          .u8(OpCode.S2C_FALL_EVENT)
                          .u8(pkt.kind & 0xff)
                          .u16(pkt.targetId & 0xffff)
                          .u16(Math.max(0, Math.min(0xffff, Math.floor(pkt.durationMs))) & 0xffff);
                      }

                      export function encodeFallEvent(pkt: FallEventPacket): Uint8Array {
                        const writer = new ByteWriter(6);
                        encodeFallEventInto(writer, pkt);
                        return writer.finish();
                      }

                        export function decodeFallEvent(data: Uint8Array): FallEventPacket {
                          if (data.byteLength < 6) throw new Error('fall event packet too short');
                          const reader = new ByteReader(data);
                          if (reader.u8() !== OpCode.S2C_FALL_EVENT) throw new Error('not a fall event packet');
                          return {
                            kind: reader.u8(),
                            targetId: reader.u16(),
                            durationMs: reader.u16(),
                          };
                        }

// ---------------------------------------------------------------------------
// 今日画板（广场共享像素画布）
//
// 上行只发「改了哪几格」，下行在服务端 200ms 窗口内合并；全量快照只在
// 打开面板 / 入场 / 跨天重建时发一次。快照 3072 字节，`ByteWriter` 会自动扩容，
// 不占 `serverPacketRing` 的 2048 字节槽位假设。
// ---------------------------------------------------------------------------

/** 编码快照时的打包暂存：`raw()` 会立刻拷贝，复用一块就够（不产生每包分配） */
const boardScratch = new Uint8Array(BOARD_BYTES);

/** 请求当日全量：`[op]`，1 字节定长 */
export function encodeBoardRequest(): Uint8Array {
  return Uint8Array.of(OpCode.C2S_BOARD_REQUEST);
}

/** 上行落笔：`[op][count u8]` + count × `[idx u16][color u8]` */
export function encodeBoardPaintInto(
  writer: ByteWriter,
  indices: Uint16Array,
  colors: Uint8Array,
  count: number,
): void {
  const total = Math.max(0, Math.min(BOARD_MAX_ENTRIES_UP, count | 0));
  writer.u8(OpCode.C2S_BOARD_PAINT).u8(total);
  for (let i = 0; i < total; i += 1) {
    writer.u16(indices[i]! & 0xffff).u8(normalizeBoardColor(colors[i]!));
  }
}

export function encodeBoardPaint(
  indices: Uint16Array,
  colors: Uint8Array,
  count: number,
): Uint8Array {
  const total = Math.max(0, Math.min(BOARD_MAX_ENTRIES_UP, count | 0));
  const writer = new ByteWriter(2 + total * 3);
  encodeBoardPaintInto(writer, indices, colors, total);
  return writer.finish();
}

/** 解上行落笔；长度与格数不自洽时返回 undefined（服务端静默丢弃，不断线） */
export function decodeBoardPaint(data: Uint8Array): BoardPaintPacket | undefined {
  if (data.byteLength < 2 || data[0] !== OpCode.C2S_BOARD_PAINT) return undefined;
  const count = data[1]!;
  if (count === 0 || count > BOARD_MAX_ENTRIES_UP) return undefined;
  if (data.byteLength !== 2 + count * 3) return undefined;
  const indices = new Uint16Array(count);
  const colors = new Uint8Array(count);
  let at = 2;
  for (let i = 0; i < count; i += 1) {
    indices[i] = data[at]! | (data[at + 1]! << 8);
    colors[i] = data[at + 2]!;
    at += 3;
  }
  return { indices, colors, count };
}

/** 下行增量：`[op][count u16]` + count × `[idx u16][color u8]` */
export function encodeBoardDeltaInto(
  writer: ByteWriter,
  indices: Uint16Array,
  colors: Uint8Array,
  count: number,
): void {
  const total = Math.max(0, Math.min(BOARD_MAX_ENTRIES_DOWN, count | 0));
  writer.u8(OpCode.S2C_BOARD_PAINT).u16(total);
  for (let i = 0; i < total; i += 1) {
    writer.u16(indices[i]! & 0xffff).u8(colors[i]! & 0x0f);
  }
}

/** 解下行增量；畸形包返回 undefined，客户端整包丢弃 */
export function decodeBoardDelta(data: Uint8Array): BoardPaintPacket | undefined {
  if (data.byteLength < 3 || data[0] !== OpCode.S2C_BOARD_PAINT) return undefined;
  const count = data[1]! | (data[2]! << 8);
  if (count === 0 || count > BOARD_MAX_ENTRIES_DOWN) return undefined;
  if (data.byteLength !== 3 + count * 3) return undefined;
  const indices = new Uint16Array(count);
  const colors = new Uint8Array(count);
  let at = 3;
  for (let i = 0; i < count; i += 1) {
    indices[i] = data[at]! | (data[at + 1]! << 8);
    colors[i] = data[at + 2]!;
    at += 3;
  }
  return { indices, colors, count };
}

/** 全量快照：`[op][flags u8][dayLen u8][day ascii][paletteVer u8][w u8][h u8]` + 4bit 位图 */
export function encodeBoardSnapshotInto(writer: ByteWriter, snapshot: BoardSnapshotPacket): void {
  packBoardCells(snapshot.cells, boardScratch);
  writer
    .u8(OpCode.S2C_BOARD_SNAPSHOT)
    .u8(snapshot.rebuilt ? BOARD_FLAG_REBUILT : 0)
    .utf8WithU8(snapshot.dayKey)
    .u8(snapshot.paletteVersion & 0xff)
    .u8(snapshot.width & 0xff)
    .u8(snapshot.height & 0xff)
    .raw(boardScratch);
}

/** 解快照；尺寸 / 位图长度不符返回 undefined，越界色号按纸底处理 */
export function decodeBoardSnapshot(data: Uint8Array): BoardSnapshotPacket | undefined {
  if (data.byteLength < 9 || data[0] !== OpCode.S2C_BOARD_SNAPSHOT) return undefined;
  const reader = new ByteReader(data);
  reader.u8();
  const flags = reader.u8();
  const dayLength = reader.u8();
  if (dayLength > reader.remaining) return undefined;
  const dayKey = reader.utf8(dayLength);
  if (reader.remaining < 3) return undefined;
  const paletteVersion = reader.u8();
  const width = reader.u8();
  const height = reader.u8();
  if (width !== BOARD_WIDTH || height !== BOARD_HEIGHT) return undefined;
  if (reader.remaining < BOARD_BYTES) return undefined;
  const cells = new Uint8Array(BOARD_CELLS);
  if (!unpackBoardCells(reader.bytes(BOARD_BYTES), cells)) return undefined;
  for (let i = 0; i < BOARD_CELLS; i += 1) {
    if (cells[i]! > BOARD_INK_COLORS) cells[i] = 0;
  }
  return {
    dayKey,
    paletteVersion,
    rebuilt: (flags & BOARD_FLAG_REBUILT) !== 0,
    width,
    height,
    cells,
  };
}

/** 跨天清空：`[op][dayLen u8][day ascii]` */
export function encodeBoardClearedInto(writer: ByteWriter, dayKey: string): void {
  writer.u8(OpCode.S2C_BOARD_CLEARED).utf8WithU8(dayKey);
}

export function encodeBoardCleared(dayKey: string): Uint8Array {
  const writer = new ByteWriter(12);
  encodeBoardClearedInto(writer, dayKey);
  return writer.finish();
}

/** 解清空包；畸形返回 undefined */
export function decodeBoardCleared(data: Uint8Array): string | undefined {
  if (data.byteLength < 2 || data[0] !== OpCode.S2C_BOARD_CLEARED) return undefined;
  const length = data[1]!;
  if (length > data.byteLength - 2) return undefined;
  return textDecoder.decode(data.subarray(2, 2 + length));
}

// ---------------------------------------------------------------------------
// 牛马园留言建议板
// ---------------------------------------------------------------------------

/**
 * 单条留言的定长头：id(2) + ageSec(4) + status(1) + nickLen(1)。
 * 后面才是三段变长文本，解码时按这段长度做「够不够读」的前置判断。
 */
const SUGGESTION_ENTRY_HEADER_BYTES = 8;
/** 列表包头：op(1) + flags(1) + count(1) + total(2) + pending(2) */
const SUGGESTION_LIST_HEADER_BYTES = 7;

/** 写一条留言（不含 opcode）：昵称与正文都按共享上限再钳一次 */
export function encodeSuggestionEntryInto(
  writer: ByteWriter,
  entry: SuggestionEntryWire,
): void {
  writer
    .u16(entry.id & 0xffff)
    .u32(Math.max(0, Math.floor(entry.ageSec)))
    .u8(normalizeSuggestionStatus(entry.status));
  writer.utf8WithU8(truncateName(entry.nick));
  writer.utf8WithU16(truncateSuggestionText(entry.text, SUGGESTION_TEXT_MAX_CHARS));
  writer.utf8WithU16(
    truncateSuggestionText(entry.reply, SUGGESTION_REPLY_MAX_CHARS),
  );
}

/**
 * 列表页：`[op][flags u8][count u8][total u16][pending u16]` + count × entry。
 *
 * 一页一包：累计到 `SUGGESTION_PACKET_BUDGET` 就停下并把 `HasMore` 置真。
 * 与聊天历史同一条纪律——截断由编码器自己置位，不能指望调用方判断，
 * 否则「这页没装完」会静默变成「没有更早的留言」。
 */
export function encodeSuggestionListInto(
  writer: ByteWriter,
  packet: SuggestionListPacket,
): void {
  const baseOffset = writer.offset;
  writer
    .u8(OpCode.S2C_SUGGESTION_LIST)
    .u8(packet.flags & 0xff)
    .u8(0)
    .u16(Math.max(0, Math.min(0xffff, packet.total)))
    .u16(Math.max(0, Math.min(0xffff, packet.pending)));
  let count = 0;
  let truncated = false;
  for (const entry of packet.entries) {
    const start = writer.offset;
    encodeSuggestionEntryInto(writer, entry);
    // 第一条无论如何都写进去：超长文本已在条款级被钳过，单条不会撑爆预算
    if (count > 0 && writer.offset - baseOffset > SUGGESTION_PACKET_BUDGET) {
      writer.offset = start;
      truncated = true;
      break;
    }
    count += 1;
  }
  writer.patchU8(baseOffset + 2, count);
  if (truncated) {
    writer.patchU8(baseOffset + 1, (packet.flags | SUGGESTION_LIST_FLAG.HasMore) & 0xff);
  }
}

/** 解列表页；任何一处长度不自洽都整包丢弃，不显示半条留言 */
export function decodeSuggestionList(data: Uint8Array): SuggestionListPacket | undefined {
  if (data.byteLength < SUGGESTION_LIST_HEADER_BYTES) return undefined;
  if (data[0] !== OpCode.S2C_SUGGESTION_LIST) return undefined;
  const reader = new ByteReader(data);
  reader.u8();
  const flags = reader.u8();
  const count = reader.u8();
  const total = reader.u16();
  const pending = reader.u16();
  const entries: SuggestionEntryWire[] = [];
  for (let i = 0; i < count; i += 1) {
    if (reader.remaining < SUGGESTION_ENTRY_HEADER_BYTES) return undefined;
    const id = reader.u16();
    const ageSec = reader.u32();
    const status = normalizeSuggestionStatus(reader.u8());
    const nickLength = reader.u8();
    if (nickLength > reader.remaining) return undefined;
    const nick = reader.utf8(nickLength);
    if (reader.remaining < 2) return undefined;
    const textLength = reader.u16();
    if (textLength > reader.remaining) return undefined;
    const text = reader.utf8(textLength);
    if (reader.remaining < 2) return undefined;
    const replyLength = reader.u16();
    if (replyLength > reader.remaining) return undefined;
    entries.push({ id, ageSec, status, nick, text, reply: reader.utf8(replyLength) });
  }
  return { flags, total, pending, entries };
}

/** 提交回执：`[op]` + 一条（带服务端分配的 id 与距今秒数） */
export function encodeSuggestionPostedInto(
  writer: ByteWriter,
  entry: SuggestionEntryWire,
): void {
  writer.u8(OpCode.S2C_SUGGESTION_POSTED);
  encodeSuggestionEntryInto(writer, entry);
}

export function encodeSuggestionPosted(entry: SuggestionEntryWire): Uint8Array {
  const writer = new ByteWriter(160);
  encodeSuggestionPostedInto(writer, entry);
  return writer.finish();
}

export function decodeSuggestionPosted(data: Uint8Array): SuggestionEntryWire | undefined {
  if (data.byteLength < 1 + SUGGESTION_ENTRY_HEADER_BYTES) return undefined;
  if (data[0] !== OpCode.S2C_SUGGESTION_POSTED) return undefined;
  const reader = new ByteReader(data);
  reader.u8();
  const id = reader.u16();
  const ageSec = reader.u32();
  const status = normalizeSuggestionStatus(reader.u8());
  const nickLength = reader.u8();
  if (nickLength > reader.remaining) return undefined;
  const nick = reader.utf8(nickLength);
  if (reader.remaining < 2) return undefined;
  const textLength = reader.u16();
  if (textLength > reader.remaining) return undefined;
  const text = reader.utf8(textLength);
  if (reader.remaining < 2) return undefined;
  const replyLength = reader.u16();
  if (replyLength > reader.remaining) return undefined;
  return { id, ageSec, status, nick, text, reply: reader.utf8(replyLength) };
}

/** 上行提交：`[op][len u16][utf8]`；正文按共享上限先截断再写 */
export function encodeSuggestionPost(text: string): Uint8Array {
  const writer = new ByteWriter(64);
  writer
    .u8(OpCode.C2S_SUGGESTION_POST)
    .utf8WithU16(truncateSuggestionText(text, SUGGESTION_TEXT_MAX_CHARS));
  return writer.finish();
}

/** 解上行提交；长度字段越界返回 undefined（服务端静默丢弃） */
export function decodeSuggestionPost(data: Uint8Array): { text: string } | undefined {
  if (data.byteLength < 3 || data[0] !== OpCode.C2S_SUGGESTION_POST) return undefined;
  const reader = new ByteReader(data);
  reader.u8();
  const length = reader.u16();
  if (length > reader.remaining) return undefined;
  return { text: reader.utf8(length) };
}

/** 上行列表请求：`[op][beforeId u16][limit u8]`，页长由服务端钳到上限 */
export function encodeSuggestionListRequest(request: SuggestionListRequest): Uint8Array {
  const writer = new ByteWriter(4);
  const limit = Math.max(1, Math.min(SUGGESTION_MAX_PAGE, request.limit | 0));
  writer
    .u8(OpCode.C2S_SUGGESTION_LIST)
    .u16(Math.max(0, request.beforeId) & 0xffff)
    .u8(limit);
  return writer.finish();
}

export function decodeSuggestionListRequest(
  data: Uint8Array,
): SuggestionListRequest | undefined {
  if (data.byteLength < 4 || data[0] !== OpCode.C2S_SUGGESTION_LIST) return undefined;
  const reader = new ByteReader(data);
  reader.u8();
  const beforeId = reader.u16();
  // 页长是服务端的下行预算：客户端传 0 或超限都落回 1..MAX_PAGE
  const limit = Math.max(1, Math.min(SUGGESTION_MAX_PAGE, reader.u8()));
  return { beforeId, limit };
}

/** 提交被拒：`[op][reason u8]`，只带原因，不回传原文 */
export function encodeSuggestionRejectedInto(writer: ByteWriter, reason: number): void {
  writer.u8(OpCode.S2C_SUGGESTION_REJECTED).u8(reason & 0xff);
}

export function encodeSuggestionRejected(reason: number): Uint8Array {
  const writer = new ByteWriter(SUGGESTION_REJECT_BYTES);
  encodeSuggestionRejectedInto(writer, reason);
  return writer.finish();
}

export function decodeSuggestionRejected(
  data: Uint8Array,
): { reason: number } | undefined {
  if (data.byteLength !== SUGGESTION_REJECT_BYTES) return undefined;
  if (data[0] !== OpCode.S2C_SUGGESTION_REJECTED) return undefined;
  return { reason: data[1]! };
}

// ---------------------------------------------------------------------------
// 园区各区域在场人数
// ---------------------------------------------------------------------------

/** 区域人数：`[op][corporate u16][service u16][plaza u16]`，7 字节定长 */
export function encodeRegionPopulationInto(
  writer: ByteWriter,
  packet: RegionPopulationPacket,
): void {
  writer
    .u8(OpCode.S2C_REGION_POPULATION)
    .u16(packet.corporate)
    .u16(packet.service)
    .u16(packet.plaza);
}

export function encodeRegionPopulation(packet: RegionPopulationPacket): Uint8Array {
  const writer = new ByteWriter(REGION_POPULATION_BYTES);
  encodeRegionPopulationInto(writer, packet);
  return writer.finish();
}

/** 解区域人数；长度不符或 opcode 不匹配返回 undefined，调用方静默丢弃 */
export function decodeRegionPopulation(data: Uint8Array): RegionPopulationPacket | undefined {
  if (data.byteLength !== REGION_POPULATION_BYTES) return undefined;
  if (data[0] !== OpCode.S2C_REGION_POPULATION) return undefined;
  return {
    corporate: data[1]! | (data[2]! << 8),
    service: data[3]! | (data[4]! << 8),
    plaza: data[5]! | (data[6]! << 8),
  };
}

// ---------------------------------------------------------------------------
// 牛马钱包与每日任务（服务端权威账本）
// ---------------------------------------------------------------------------

/** 请求服务端同步本人钱包与每日任务快照：`[op]`，1 字节定长 */
export function encodeWalletSyncRequest(): Uint8Array {
  return Uint8Array.of(OpCode.C2S_WALLET_SYNC);
}

/** 请求领取奖励：`[op][target u8]`，2 字节定长 */
export function encodeQuestClaim(target: number): Uint8Array {
  return Uint8Array.of(OpCode.C2S_QUEST_CLAIM, target & 0xff);
}

export function decodeQuestClaim(data: Uint8Array): { target: number } | undefined {
  if (data.byteLength !== 2 || data[0] !== OpCode.C2S_QUEST_CLAIM) return undefined;
  return { target: data[1]! };
}

/** 领奖结果回执：`[op][status u8][target u8][coins u16]`，5 字节定长 */
export function encodeQuestClaimResultInto(
  writer: ByteWriter,
  packet: QuestClaimResultPacket,
): void {
  writer
    .u8(OpCode.S2C_QUEST_CLAIM_RESULT)
    .u8(packet.status & 0xff)
    .u8(packet.target & 0xff)
    .u16(Math.max(0, Math.min(0xffff, Math.floor(packet.coins))));
}

export function encodeQuestClaimResult(packet: QuestClaimResultPacket): Uint8Array {
  const writer = new ByteWriter(5);
  encodeQuestClaimResultInto(writer, packet);
  return writer.finish();
}

export function decodeQuestClaimResult(data: Uint8Array): QuestClaimResultPacket | undefined {
  if (data.byteLength !== 5 || data[0] !== OpCode.S2C_QUEST_CLAIM_RESULT) return undefined;
  return {
    status: data[1]!,
    target: data[2]!,
    coins: data[3]! | (data[4]! << 8),
  };
}

/** 编码钱包与任务状态快照，超出单包预算自动截断流水并回填条数 */
export function encodeWalletStateInto(writer: ByteWriter, packet: WalletStatePacket): void {
  const start = writer.offset;
  const questCount = Math.min(DAILY_QUEST_DEFS.length, packet.progressSec.length);
  writer
    .u8(OpCode.S2C_WALLET_STATE)
    .utf8WithU8(packet.dayKey.slice(0, 16))
    .u32(Math.max(0, Math.min(MAX_WALLET_BALANCE, Math.floor(packet.balance))))
    .u32(Math.max(0, Math.min(MAX_WALLET_BALANCE, Math.floor(packet.totalEarned))))
    .u32(Math.max(0, Math.min(MAX_WALLET_BALANCE, Math.floor(packet.todayEarned))))
    .u8(packet.claimedMask & 0xff)
    .u8(packet.activeQuestCode & 0xff)
    .u8(questCount);

  for (let i = 0; i < questCount; i += 1) {
    writer.u16(Math.max(0, Math.min(0xffff, Math.floor(packet.progressSec[i] ?? 0))));
  }

  const countAt = writer.offset;
  writer.u8(0);
  let written = 0;
  const maxEntries = Math.min(WALLET_MAX_LEDGER, packet.ledger.length);
  for (let i = 0; i < maxEntries; i += 1) {
    const entry = packet.ledger[i]!;
    const title = entry.title.slice(0, 48);
    // 预估最坏字节数：1(kind) + 4(amount) + 4(ageSec) + 1(len) + title.length*3
    const before = writer.offset;
    if (before - start + 10 + title.length * 3 > WALLET_PACKET_BUDGET) {
      const estimatedExact = before - start + 10 + textEncoder.encode(title).length;
      if (estimatedExact > WALLET_PACKET_BUDGET) break;
    }
    writer
      .u8(entry.kind & 0xff)
      .i32(Math.trunc(entry.amount))
      .u32(Math.max(0, Math.floor(entry.ageSec)))
      .utf8WithU8(title);
    written += 1;
  }
  writer.patchU8(countAt, written);
}

export function encodeWalletState(packet: WalletStatePacket): Uint8Array {
  const writer = new ByteWriter(512);
  encodeWalletStateInto(writer, packet);
  return writer.finish();
}

export function decodeWalletState(data: Uint8Array): WalletStatePacket | undefined {
  if (data.byteLength < 18 || data[0] !== OpCode.S2C_WALLET_STATE) return undefined;
  const reader = new ByteReader(data);
  reader.u8();
  const dayLen = reader.u8();
  if (dayLen > reader.remaining) return undefined;
  const dayKey = reader.utf8(dayLen);
  if (reader.remaining < 15) return undefined;
  const balance = reader.u32();
  const totalEarned = reader.u32();
  const todayEarned = reader.u32();
  const claimedMask = reader.u8();
  const activeQuestCode = reader.u8();
  const questCount = reader.u8();
  if (reader.remaining < questCount * 2 + 1) return undefined;
  const progressSec: number[] = [];
  for (let i = 0; i < questCount; i += 1) {
    progressSec.push(reader.u16());
  }
  const ledgerCount = reader.u8();
  const ledger: WalletLedgerWire[] = [];
  for (let i = 0; i < ledgerCount; i += 1) {
    if (reader.remaining < 10) return undefined;
    const kind = reader.u8();
    const amount = reader.i32();
    const ageSec = reader.u32();
    const titleLen = reader.u8();
    if (titleLen > reader.remaining) return undefined;
    const title = reader.utf8(titleLen);
    ledger.push({ kind, amount, ageSec, title });
  }
  return {
    dayKey,
    balance,
    totalEarned,
    todayEarned,
    progressSec,
    claimedMask,
    activeQuestCode,
    ledger,
  };
}

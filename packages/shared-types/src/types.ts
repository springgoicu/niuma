/**
 * 领域契约：客户端、服务端、捏人端共同消费的唯一真相。
 * 该文件不依赖任何运行时，可被 Bun / Node / 浏览器直接引用。
 */

import type { AuraId } from './catalog';
import type { CareerSummary } from './career';
import type { Direction, Pose } from './constants';
import type { DanmakuMode } from './danmaku';

export type Species = 'cow' | 'horse';

/**
 * 颜色槽的线协议顺序，编码时按此序逐槽写 u16。
 * 追加只允许放在末尾：偏移由数组下标推导，插队会让旧字节解成别的部位。
 */
export const APPEARANCE_COLOR_KEYS = [
  'body',
  'pattern',
  'hoof',
  'eyes',
  'extra',
  'snout',
  'tail',
  'headwear',
  'eyewear',
  'neckwear',
  'hairstyle',
] as const;

export type AppearanceColorKey = (typeof APPEARANCE_COLOR_KEYS)[number];

export interface CharacterAppearance {
  species: Species;
  /** 11 个独立色槽：前 5 个是整体，后 6 个跟随各自的属性 */
  colors: {
    /** 主体色，32-bit HEX */
    body: number;
    /** 斑纹色 */
    pattern: number;
    /** 蹄铁色 */
    hoof: number;
    /** 眼睛色 */
    eyes: number;
    /** 牛角 / 马鬃色 */
    extra: number;
    /** 口鼻色 */
    snout: number;
    /** 尾巴色 */
    tail: number;
    /** 头饰色 */
    headwear: number;
    /** 眼镜色 */
    eyewear: number;
    /** 颈饰色 */
    neckwear: number;
    /** 发型色 */
    hairstyle: number;
  };
  parts: {
    /** 奶牛斑纹 / 马蹄踏雪 */
    patternId: number;
    /** 宽牛吻 / 狭长马吻 */
    snoutId: number;
    /** 牛独有配件 (0: 无, 1: 尖角, 2: 弯角, 3: 断角) */
    hornId?: number;
    /** 马独有配件 (0: 短鬃, 1: 披肩长发, 2: 朋克莫西干) */
    maneId?: number;
    tailId: number;
  };
  cosmetics: {
    /** 头饰：学士帽 / 鸭舌帽 / 贝雷帽 / 安全帽 / 礼帽 */
    headwear?: string;
    /** 眼镜：圆框 / 墨镜 / 单眼镜 */
    eyewear?: string;
    /** 颈饰：围巾 / 项圈 / 挂脖耳机 */
    neckwear?: string;
    /** 发型：寸头 / 齐刘海 / 马尾 / 爆炸头 / 大背头 */
    hairstyle?: string;
  };
  /** 创始 VIP 专属发光特效（缺省或 'none' 表示无） */
  aura?: AuraId;
}

/**
 * 线协议操作码。使用 frozen 对象而非 const enum：
 * 1) isolatedModules 下 const enum 无法跨包内联；
 * 2) 需要运行时反查做日志与断言。
 */
export const OpCode = {
  C2S_MOVE: 0x01,
  S2C_SYNC_ENTITIES: 0x02,
  C2S_ACTION: 0x03,
  S2C_CHAT_BROADCAST: 0x04,
  S2C_ENTITY_SPAWN: 0x05,
  S2C_ENTITY_DESPAWN: 0x06,
  C2S_HELLO: 0x10,
  S2C_WELCOME: 0x11,
  C2S_SET_APPEARANCE: 0x12,
  S2C_APPEARANCE: 0x13,
  C2S_PING: 0x14,
  S2C_PONG: 0x15,
  C2S_CHAT: 0x16,
  S2C_QUEUE_STATUS: 0x17,
  S2C_QUEUE_REJECTED: 0x18,
  S2C_SEAT_STATE: 0x19,
  S2C_CHAT_REJECTED: 0x1a,
  /** 设置常驻状态：`[op][len u16][utf8]`，空字符串表示清除 */
  C2S_SET_STATUS: 0x1b,
  /** 状态变更广播：`[op][entityId u16][len u16][utf8]` */
  S2C_STATUS: 0x1c,
  /** 系统提示（进园 / 离园等）：`[op][kind u8][entityId u16][len u16][utf8]` */
  S2C_SYSTEM_NOTICE: 0x1d,
  /** 拉取更早的聊天：`[op][beforeMsgId u16][limit u8]` */
  C2S_CHAT_HISTORY: 0x1e,
  /** 历史聊天页：`[op][flags u8][count u8]` + count × entry */
  S2C_CHAT_HISTORY: 0x1f,
  // 0x20 永久留空；号段清单见 docs/protocol-tombstones.md。
  /**
   * 发泄结算：`[op][attackerId u16][targetId u16][x u16][y u16]`。
   *
   * 姿态与位移本身走 Tick，这条包只补 Tick 表达不了的两件事：归因与受击者硬直。
   * 空放（没打到人）也发一条，`targetId = 0`。
   */
  S2C_VENT: 0x21,
  /** 考勤摘要补报：`[op][len u8][payload]`，服务端只做内存转发 */
  C2S_CAREER: 0x22,
  /** 考勤摘要广播：`[op][entityId u16][len u8][payload]` */
  S2C_CAREER: 0x23,
  // 0x24–0x27 永久留空；号段清单见 docs/protocol-tombstones.md。
  /** 改工牌名：`[op][len u16][utf8]`；空名与政治敏感由服务端保留原名 */
  C2S_SET_NAME: 0x28,
  /** 改名广播：`[op][entityId u16][len u16][utf8]` */
  S2C_NAME: 0x29,
  // 0x2a–0x2f 永久留空；号段清单见 docs/protocol-tombstones.md。
  /** 小黑屋处置：`[op][entityId u16][phase u8][flags u8][seconds u16][guardId u16]` */
  S2C_JAIL: 0x30,
  /** 救护车同步：`[op][id u8][state u8][x u16][y u16][flags u8]`，8 字节定长。 */
  S2C_AMBULANCE: 0x31,
  /** 伤员状态：`[op][entityId u16][state u8][seconds u16]`，6 字节定长。 */
  S2C_PATIENT: 0x32,
  // 0x33–0x43 永久留空；号段清单见 docs/protocol-tombstones.md。
  /** 玩家特效广播：`[op][effect u8][sourceId u16][targetId u16][extraId u16][durationMs u16][flags u8]` */
  S2C_PLAYER_EFFECT: 0x44,
  // 0x45–0x5d 永久留空；号段清单见 docs/protocol-tombstones.md。
  /** 全园区交互播报：`[op][kind u8][actorId u16][x u16][y u16][len u8][utf8]` */
  S2C_ACTIVITY: 0x5e,
  /** 客户端上报本机私有互动：`[op][kind u8][sub u8]`，3 字节定长。 */
  C2S_ACTIVITY: 0x5f,
  // 0x60–0x69 永久留空；号段清单见 docs/protocol-tombstones.md。
  /** 滑倒 / 翻滚等搞笑倒地演出 */
  S2C_FALL_EVENT: 0x6a,
  // 0x6b–0x6d 永久留空；号段清单见 docs/protocol-tombstones.md。
  /** 今日画板全量请求：`[op]`，1 字节定长；打开面板或重连后补全量 */
  C2S_BOARD_REQUEST: 0x6e,
  /** 今日画板落笔：`[op][count u8]` + count × `[idx u16][color u8]`，1..64 条 */
  C2S_BOARD_PAINT: 0x6f,
  /** 今日画板全量：`[op][flags u8][dayLen u8][day ascii][paletteVer u8][w u8][h u8]` + 4bit 位图 */
  S2C_BOARD_SNAPSHOT: 0x70,
  /** 今日画板增量：`[op][count u16]` + count × `[idx u16][color u8]`，≤512 条 */
  S2C_BOARD_PAINT: 0x71,
  /** 今日画板跨天清空：`[op][dayLen u8][day ascii]` */
  S2C_BOARD_CLEARED: 0x72,
  /** 留言建议板拉取一页：`[op][beforeId u16][limit u8]`，4 字节定长；beforeId = 0 表示最新页 */
  C2S_SUGGESTION_LIST: 0x73,
  /** 留言建议板提交：`[op][len u16][utf8]`；长度由服务端再钳制一次 */
  C2S_SUGGESTION_POST: 0x74,
  /** 留言列表页：`[op][flags u8][count u8][total u16][pending u16]` + count × entry */
  S2C_SUGGESTION_LIST: 0x75,
  /** 留言提交回执（带服务端分配的 id 与时间）：`[op]` + entry */
  S2C_SUGGESTION_POSTED: 0x76,
  /** 留言被拒：`[op][reason u8]`，2 字节定长；未知原因由客户端降级为通用文案 */
  S2C_SUGGESTION_REJECTED: 0x77,
  /** 上报本机正在听的歌名：`[op][len u16][utf8]`，空字符串表示停止 */
  C2S_SET_MUSIC: 0x78,
  /** 正在听广播：`[op][entityId u16][len u16][utf8]` */
  S2C_MUSIC: 0x79,
  /**
   * 区域在场人数（真人 + AI 同事）：`[op][corporate u16][service u16][plaza u16]`，7 字节定长。
   *
   * 低频节流下发（约 2s），只在计数变化或新玩家入场时发送；
   * 园区野地不属于任何分组，因此三数之和可能小于总在线数。
   */
  S2C_REGION_POPULATION: 0x7a,
  /** 请求服务端同步本人钱包与每日任务快照：`[op]`，1 字节定长 */
  C2S_WALLET_SYNC: 0x7b,
  /** 请求领取每日任务或全勤满贯奖：`[op][target u8]`，2 字节定长 */
  C2S_QUEST_CLAIM: 0x7c,
  /** 下发本人权威钱包与每日任务状态（仅单播本人，不广播） */
  S2C_WALLET_STATE: 0x7d,
  /** 领奖结果回执：`[op][status u8][target u8][coins u16]`，5 字节定长 */
  S2C_QUEST_CLAIM_RESULT: 0x7e,
} as const;

/**
 * 小黑屋阶段：
 * 1 警告（只发本人）、2 保安出动、3 押送中、4 预留（不发送）、5 松手放人。
 *
 * 没有禁足时长：押到反省点即发 5，移动 / 动作立刻恢复。
 */
export const JAIL_PHASE = {
  Warn: 1,
  Dispatch: 2,
  Escort: 3,
  Jailed: 4,
  Released: 5,
} as const;

/** 小黑屋包 flags：bit0 表示接收者就是被处置者本人 */
export const JAIL_FLAG_SELF = 1;

/**
 * 小黑屋处置包（`S2C_JAIL`）。
 *
 * `seconds` 保留字段：当前所有阶段都填 0（没有禁足倒计时）。`guardId = 0`
 * 表示这次事件没有保安参与（例如只警告）。
 */
export interface JailPacket {
  entityId: number;
  phase: number;
  self: boolean;
  seconds: number;
  guardId: number;
}

/** 救护车四态：停泊 / 出警 / 拖拽 / 空车返航 */
export const AMBULANCE_STATE = {
  Idle: 0,
  Dispatched: 1,
  Transporting: 2,
  Returning: 3,
} as const;
export type AmbulanceState = (typeof AMBULANCE_STATE)[keyof typeof AMBULANCE_STATE];

/** 救护车 flags：bit0 警灯鸣闪，bit1 车厢内有伤员 */
export const AMBULANCE_FLAG_SIREN = 1;
export const AMBULANCE_FLAG_CARRYING = 1 << 1;

export interface AmbulancePacket {
  id: number;
  state: AmbulanceState;
  /** 量化坐标（1/8 像素） */
  x: number;
  y: number;
  flags: number;
}

/** 伤员状态：昏迷 / 病床治疗 / 工伤保护 */
export const PATIENT_STATE = {
  None: 0,
  Incapacitated: 1,
  Treating: 2,
  Shielded: 3,
} as const;
export type PatientState = (typeof PATIENT_STATE)[keyof typeof PATIENT_STATE];

export interface PatientStatusPacket {
  entityId: number;
  state: PatientState;
  /** 剩余秒数：治疗倒计时 / 免疫护盾剩余时间；昏迷为 0 */
  seconds: number;
}

export type OpCodeValue = (typeof OpCode)[keyof typeof OpCode];

export interface EntitySnapshot {
  id: number;
  /** 量化坐标（1/8 像素） */
  x: number;
  y: number;
  /** 位打包后的朝向 + 姿态 + 移动标志 */
  state: number;
}

export interface MovePacket extends EntitySnapshot {
  /** 客户端单调递增序号，用于防重复 */
  clientSequence?: number;
  /** 客户端时间戳（毫秒），用于延迟估计 */
  clientTimestampMs?: number;
}

export interface SpawnPacket {
  id: number;
  x: number;
  y: number;
  state: number;
  name: string;
  appearance: CharacterAppearance;
  /** 常驻状态：空串（或旧包缺省）表示没设置 */
  status?: string;
  /** 当前正在听的歌名：空串（或旧包缺省）表示没在听；头顶槽位优先显示它 */
  music?: string;
  /**
   * 服务端口径的已在线秒数：发送入场包那一刻的会话时长。
   * 旧服务端不带这一段时为 undefined，客户端退化为「首次看到起算」。
   */
  onlineSec?: number;
  /**
   * 本人自报的考勤摘要（服务端内存转发）。
   * 旧服务端不带这一段时为 undefined，工牌显示「未上报」而不是 0。
   */
  career?: CareerSummary;
  /**
   * 实体角色（0 普通 / 1 保安）。只有保安才写这一段；
   * 旧服务端不带时为 undefined，客户端按普通实体渲染，不画警灯。
   */
  role?: number;
  /** 是否创始 VIP（仅 VIP 才写尾段） */
  vip?: boolean;
  /** 公开唯一用户 ID（`NM-XXXXXXXX`，仅真人有效 uid 才写尾段） */
  uid?: string;
}

/** 考勤摘要广播：`entityId` 是被围观者，payload 与 HELLO / SPAWN 的尾部段一致。 */
export interface CareerBroadcastPacket {
  entityId: number;
  career: CareerSummary;
}

export interface WelcomePacket {
  entityId: number;
  tick: number;
  x: number;
  y: number;
  /** 服务端裁决后的权威 state：客户端据此初始化朝向与姿态，不再自行假设 */
  state: number;
  /**
   * 服务端采信并结算后的本次会话已在线秒数。
   *
   * 客户端拿它当 `welcomeAt` 的基准，断线重连后接着算而不是从 0 开始；
   * 旧服务端不带这一段时缺席，按 0 处理，行为退化成「重连归零」。
   */
  sessionSec?: number;
  /** 服务端权威裁决的创始 VIP 身份 */
  vip?: boolean;
}

/**
 * 上一次会话的落点，随 `C2S_HELLO` 上报。
 *
 * 一律当作不可信输入：坐标必须落在可行走的陆地上，座位必须仍然空闲，
 * 裁决权完全在服务端（`resolveSpawn`）。姿态不允许 `Walk`——移动状态不跨会话。
 */
export interface ResumeState {
  /** 世界像素坐标 */
  x: number;
  y: number;
  direction: Direction;
  pose: Pose;
  /** 上次所坐的座位 id；0 表示当时没坐 */
  seatId: number;
}

/**
 * 园区频道发言（`S2C_CHAT_BROADCAST`）。
 *
 * `colorIndex` / `danmakuMode` 是发送时选定的弹幕外观，服务端钳制后原样广播：
 * 所有接收端看到的颜色与模式必须一致，不能各自按本地偏好重算。
 */
export interface ChatPacket {
  entityId: number;
  msgId: number;
  /** 调色板预设索引，已归一化到 0~7 */
  colorIndex: number;
  danmakuMode: DanmakuMode;
  text: string;
  /** 发送者昵称快照（可选尾段）：全园广播时即使说话者在视野外也能正常署名 */
  senderName?: string;
  /** 发送者物种快照（可选尾段）：全园广播时用于弹幕图标展示 */
  senderSpecies?: Species;
}

/** 客户端发言（`C2S_CHAT`）：服务端复核前先由客户端带上弹幕外观 */
export interface ChatSendPacket {
  /** 调色板预设索引；越界由服务端回落到默认白 */
  colorIndex: number;
  danmakuMode: DanmakuMode;
  text: string;
}

/**
 * 发泄结算事件（`S2C_VENT`）。
 *
 * `x` / `y` 是服务端结算后的受击者权威位置（1/8px 定点，与移动包同口径）。
 * 受害者客户端必须直接采用它：击退只有 32px，低于本地和解的 128px 漂移阈值，
 * 光等 Tick 回正会留下一次「先被拉开、再被拽回」的抖动。
 * 空放时 `targetId = 0`，`x` / `y` 无意义。
 */
export interface VentEventPacket {
  attackerId: number;
  targetId: number;
  x: number;
  y: number;
}

/**
 * 系统提示包：文案已由发送方套好模板，客户端只负责按 `kind` 选样式。
 * `entityId = 0` 表示没有具体对象（例如本地的在岗提醒）。
 */
export interface SystemNoticePacket {
  kind: number;
  entityId: number;
  text: string;
}

/**
 * 全园区交互播报包：文案已由服务端套好模板。
 *
 * `kind` 见 `ACTIVITY_KIND`；`x / y` 是已经反量化回来的世界坐标，
 * 客户端用小地图标记定位，不再从实体表反查（远处主角根本没有实体）。
 */
export interface ActivityPacket {
  kind: number;
  /** 事件主角的实体 id；已离场的播报仍然带原 id，仅作展示 */
  actorId: number;
  x: number;
  y: number;
  text: string;
}

/** 客户端上报本机私有互动：`sub` 只作展示细分，服务端不采信坐标 */
export interface ActivityReportPacket {
  kind: number;
  sub: number;
}

/**
 * 今日画板全量快照（`S2C_BOARD_SNAPSHOT`）。
 *
 * `cells` 是解包后的 4bit 色号（长度 `BOARD_CELLS`），不是线上字节：
 * 解码器已经做过长度与色号钳制，客户端拿到就能直接画。
 */
export interface BoardSnapshotPacket {
  /** 园区日期键 `YYYY-MM-DD`，用于发现跨天与日志 */
  dayKey: string;
  paletteVersion: number;
  /** 跨天重建：客户端可播一次淡出，普通补发为 false */
  rebuilt: boolean;
  width: number;
  height: number;
  cells: Uint8Array;
}

/**
 * 画板增量（`S2C_BOARD_PAINT` / `C2S_BOARD_PAINT`）。
 *
 * `indices` 是格下标（0..6143），`colors` 是 0..12 的色号；
 * 两个数组都是定长视图，`count` 之前的部分才有效。
 */
export interface BoardPaintPacket {
  indices: Uint16Array;
  colors: Uint8Array;
  count: number;
}

/**
 * 一条历史聊天。
 *
 * `name` 是发送时的昵称快照：发送者可能早就离场，客户端名字表里查不到，
 * 只有 `entityId` 的话会退化成「匿名牛马」。
 * 时间用「距今秒数」而不是服务端时间戳——客户端按自己的时钟还原，
 * 两端时钟不一致也不会出现「历史比现在还新」的倒流。
 */
export interface ChatHistoryEntry {
  msgId: number;
  entityId: number;
  /** 距今秒数：客户端用 `Date.now() - ageSec * 1000` 还原 */
  ageSec: number;
  name: string;
  text: string;
}

/** 历史页；`flags` 见 `CHAT_HISTORY_FLAG`（首屏快照 / 还有更早的） */
export interface ChatHistoryPacket {
  flags: number;
  entries: ChatHistoryEntry[];
}

/** 上翻请求：`beforeMsgId = 0` 表示「要最新一页」 */
export interface ChatHistoryRequest {
  beforeMsgId: number;
  limit: number;
}

/**
 * 当前主导压力的维度。0 表示三项都健康，其余用于客户端解释「为什么在排队」：
 * 带宽看的是实测出口字节，人数看的是准入容量，Tick 看的是 p95 是否逼近预算。
 */
export const LIMIT_KIND = {
  None: 0,
  Bandwidth: 1,
  Players: 2,
  Tick: 3,
} as const;

export type LimitKind = (typeof LIMIT_KIND)[keyof typeof LIMIT_KIND];

export const QUEUE_REJECT_REASON = {
  /** 队列已达动态上限，直接拒绝，避免请求无限堆积 */
  QueueFull: 1,
  /** 排队超过最长等待时间，主动劝退 */
  WaitTimeout: 2,
} as const;

export type QueueRejectReason = (typeof QUEUE_REJECT_REASON)[keyof typeof QUEUE_REJECT_REASON];

/** 聊天被拦下的原因：客户端只负责换一句人话，不暴露具体词条 */
export const CHAT_REJECT_REASON = {
  /** 命中政治类词条：整条消息不广播 */
  Political: 1,
  /** 触发限速窗口：5s 内第 4 条起 */
  RateLimited: 2,
} as const;

/** 排队位次快照：排队者每秒收到一条，零广播、零同步 */
export interface QueueStatusPacket {
  /** 服务端分配的排队号，仅用于日志串联与重连排查 */
  ticket: number;
  /** 从 1 开始的前方人数 */
  position: number;
  /** 队列总长度（含自己） */
  length: number;
  /** 预计等待秒数 */
  etaSec: number;
  /** 当前准入容量（AIMD 自适应后的人数上限） */
  capacity: number;
  dominant: LimitKind;
  /** 综合水位千分比，0..1000 */
  utilizationPermille: number;
}

export interface QueueRejectedPacket {
  reason: QueueRejectReason;
}

/**
 * 区域在场人数（`S2C_REGION_POPULATION`）。
 *
 * 口径是「真人 + AI 同事」合计，用于导览卡告诉玩家哪片更热闹；
 * 与 `world.humans`（准入 / 排队 / 在线统计的唯一口径）无关，永不混用。
 */
export interface RegionPopulationPacket {
  /** 企业区：含企业楼内工作区 / 会议室 / 电影院 / 教堂 */
  readonly corporate: number;
  /** 服务区：含医院 / 监狱 */
  readonly service: number;
  /** 中央迎宾广场（仅广场范围，不含园区野地） */
  readonly plaza: number;
}

export const DEFAULT_APPEARANCE: Record<Species, CharacterAppearance> = {
  cow: {
    species: 'cow',
    colors: {
      body: 0xf3efe4,
      pattern: 0x2a2622,
      hoof: 0x3a3532,
      eyes: 0x1d1a17,
      extra: 0xe6d6b4,
      // 口鼻与尾巴默认跟随主体色，跟改造前「口鼻借 body 染色」的观感一致
      snout: 0xf3efe4,
      tail: 0xf3efe4,
      headwear: 0x2c4a7c,
      eyewear: 0x66756a,
      neckwear: 0xc94f3a,
      hairstyle: 0x2a2622,
    },
    parts: {
      patternId: 1,
      snoutId: 0,
      hornId: 1,
      tailId: 0,
    },
    cosmetics: {
      headwear: 'cap',
      eyewear: 'round',
      neckwear: 'scarf',
      hairstyle: 'buzz',
    },
    aura: 'none',
  },
  horse: {
    species: 'horse',
    colors: {
      body: 0xa96c3c,
      pattern: 0xf0ebdf,
      hoof: 0x4a3b2e,
      eyes: 0x1d1a17,
      extra: 0x3b2a1d,
      snout: 0xa96c3c,
      tail: 0xa96c3c,
      headwear: 0x2c4a7c,
      eyewear: 0x66756a,
      neckwear: 0x2c4a7c,
      hairstyle: 0x3b2a1d,
    },
    parts: {
      patternId: 1,
      snoutId: 1,
      maneId: 1,
      tailId: 1,
    },
    cosmetics: {
      headwear: 'none',
      eyewear: 'monocle',
      neckwear: 'collar',
      hairstyle: 'none',
    },
    aura: 'none',
  },
};

// ---------------------------------------------------------------------------
// Phase 2-4 像素职场 GTA 扩展包定义
// ---------------------------------------------------------------------------

export const FALL_KIND = {
  Slip: 0,
  Tumble: 1,
  Tornado: 2,
} as const;

export interface FallEventPacket {
  kind: number;
  targetId: number;
  durationMs: number;
}


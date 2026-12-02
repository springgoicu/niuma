/**
 * 广场「牛马园留言建议板」共享契约。
 *
 * 一块全服共用的留言板：玩家只能提交与浏览，**回复 / 改状态 / 隐藏只有园区后台能做**，
 * 因此本期的网络写入口只有「提交」一条，回复字段永远由服务端下发。
 *
 * 纪律：
 * - 「是否解决」只有两态（待查看 / 已解决），新建默认待查看；
 * - 时间一律走 `ageSec`（距今秒数），由客户端用 `serverNow()` 折算，包里不传绝对时间；
 * - 隐藏（软删除）只存在于服务端与落盘档，永远不下发——游戏里看不到它存在；
 * - 本文件只做纯数据与纯函数，禁止 Pixi / React / DOM / Node 依赖（服务端与 Worker 共用）。
 */

/** 留言处理状态：两态，对应「是否解决」 */
export const SUGGESTION_STATUS = {
  Pending: 0,
  Resolved: 1,
} as const;

/**
 * 提交被拒的原因。
 *
 * 客户端按枚举给文案，未知值一律落到「稍后再试」的通用说法——
 * 新服务端加原因时，旧客户端不应该卡死在空白提示上。
 */
export const SUGGESTION_REJECT = {
  /** 距上一条太近（60s 冷却） */
  Cooldown: 0,
  /** 园区词表命中，整条拒绝 */
  Moderation: 1,
  /** 本人待查看条数已达上限 */
  Quota: 2,
  /** 正文为空或全是空白 */
  Empty: 3,
  /** 不在留言板互动范围内（服务端自己的坐标判定） */
  NotNear: 4,
} as const;

/** 正文上限：按码点计，与输入框计数共用同一把尺子 */
export const SUGGESTION_TEXT_MAX_CHARS = 120;
/** 园区回复上限：后台录入同样受这条约束 */
export const SUGGESTION_REPLY_MAX_CHARS = 120;

/** 提交被拒包：op(1) + reason(1)，与聊天拒绝同构 */
export const SUGGESTION_REJECT_BYTES = 2;
/** 列表每页条数：面板首屏与「加载更早」共用 */
export const SUGGESTION_PAGE_SIZE = 8;
/** 单次请求允许的最大页长：客户端传什么都不能改大服务端预算 */
export const SUGGESTION_MAX_PAGE = 12;
/**
 * 单个列表包的下行预算。
 *
 * 一条 120 字中文 + 120 字回复约 780 字节，8 条一页接近 1900；
 * 超出就截断并置 `HasMore`，让客户端「加载更早」，不做分包协议。
 */
export const SUGGESTION_PACKET_BUDGET = 1900;

/** 列表包 flags：位标记而不是枚举，将来加筛选不用开新包 */
export const SUGGESTION_LIST_FLAG = {
  /** 本页之外还有更早的留言 */
  HasMore: 1,
} as const;

/** 内存与落盘的条目上限：超量先淘汰最旧的已解决，再淘汰最旧 */
export const SUGGESTION_MAX_ENTRIES = 200;
/** 保留天数上限：超期条目在剪枝时丢弃 */
export const SUGGESTION_TTL_MS = 90 * 24 * 60 * 60 * 1000;
/** 同一条连接两条留言之间至少隔多久 */
export const SUGGESTION_POST_INTERVAL_MS = 60_000;
/** 列表请求的最小间隔：反复开关面板不应把服务端刷穿 */
export const SUGGESTION_LIST_INTERVAL_MS = 500;
/** 单个设备同时处于「待查看」的条数上限：挡住一个人刷满整块板 */
export const SUGGESTION_MAX_PENDING_PER_DEVICE = 5;

/** 线协议里的一条留言：不含作者设备号，也不含隐藏标记 */
export interface SuggestionEntryWire {
  id: number;
  /** 距今秒数：客户端用 `serverNow() - ageSec * 1000` 还原 */
  ageSec: number;
  status: number;
  nick: string;
  text: string;
  /** 园区回复；空串表示还没回复 */
  reply: string;
}

/** 列表页：`flags` 见 `SUGGESTION_LIST_FLAG` */
export interface SuggestionListPacket {
  flags: number;
  /** 过滤隐藏后的总条数 */
  total: number;
  /** 待查看条数 */
  pending: number;
  entries: SuggestionEntryWire[];
}

/** 上翻请求：`beforeId = 0` 表示「要最新一页」 */
export interface SuggestionListRequest {
  beforeId: number;
  limit: number;
}

/** 未知状态一律按「待查看」处理：宁可显示未处理，也不把已解决的条目说成待办 */
export function normalizeSuggestionStatus(value: number): number {
  return value === SUGGESTION_STATUS.Resolved ? SUGGESTION_STATUS.Resolved : SUGGESTION_STATUS.Pending;
}

/** 状态文案：唯一事实源，面板与测试共用 */
export function suggestionStatusLabel(status: number): string {
  return status === SUGGESTION_STATUS.Resolved ? '已解决' : '待查看';
}

/**
 * 正文规范化：去控制字符、折叠空白、按码点截断。
 *
 * 与聊天同一套尺子：服务端在落库前必再跑一次，客户端计数只是提前告知。
 */
export function truncateSuggestionText(
  text: string,
  maxChars = SUGGESTION_TEXT_MAX_CHARS,
): string {
  const cleaned = text
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length === 0) return '';
  let out = '';
  let count = 0;
  for (const ch of cleaned) {
    if (count >= maxChars) break;
    out += ch;
    count += 1;
  }
  return out;
}

/** 字符数（按码点）：输入框计数用，emoji 不会被算成两个 */
export function suggestionCharCount(text: string): number {
  let count = 0;
  for (const _ch of text) count += 1;
  return count;
}

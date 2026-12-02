/** 服务端权威 Tick 频率（Hz） */
export const TICK_RATE = 20;
export const TICK_MS = 1000 / TICK_RATE;

/** 定点精度：1 单位 = 1/8 像素，u16 覆盖 0..8191.875px */
export const FIXED_SCALE = 8;

export const WORLD_WIDTH = 8192;
export const WORLD_HEIGHT = 8192;

/**
 * AOI 视野半径（像素）。
 * 世界倍率降到 1.5 后，2560 宽的屏上一屏就横跨 1707 世界像素，半对角线约 979，
 * 900 会让屏幕四角的角色不出现在视野里（走到边上才突然出现）；提到 1000 盖住它。
 */
export const VIEW_RADIUS = 1000;
/** 空间哈希单元边长（像素），与视野半径同阶以减少跨格抖动 */
export const CELL_SIZE = 512;

/**
 * 玩家移动速度（像素/秒）。
 * 世界按 1.25 放大后同比提到 165：同一段路走的秒数不变，手感不会变「拖」。
 */
export const MOVE_SPEED = 185;
/** 单 Tick 允许的最大位移（像素），含 15% 抖动容差 */
export const MAX_STEP = (MOVE_SPEED * TICK_MS) / 1000;

export const MAX_CHAT_CHARS = 160;
/** 昵称为空或被审核拦下时的兜底工牌名：协议钳制与客户端回退必须用同一个字面量 */
export const FALLBACK_NICKNAME = '无名牛马';
/** 昵称字符数上限（按码点计）：输入框与协议共用 */
export const MAX_NAME_CHARS = 16;
/** 昵称字节上限：与 C2S_HELLO / S2C_SPAWN 的 u8 长度字段对齐 */
export const MAX_NAME_BYTES = 48;
/**
 * 昵称在头顶的显示宽度上限：半角 1、全角 2，16 单位 = 8 个汉字。
 * 名字比这个宽就会横跨两个身位，压住邻座的头顶——超出的部分换省略号。
 */
export const MAX_NAME_DISPLAY_UNITS = 16;
/**
 * 状态标签的长度预算：与昵称共用一把显示宽尺子，但是**独立的一份额度**。
 * 16 显示宽 = 8 个汉字或 8 个 emoji；状态独占头顶一行，不与昵称宽度叠加。
 */
export const MAX_STATUS_CHARS = 16;
/** 状态字节上限：与 HELLO / SPAWN 尾部扩展段的 u8 长度字段对齐 */
export const MAX_STATUS_BYTES = 48;
export const MAX_STATUS_DISPLAY_UNITS = 16;
/**
 * 正在听的歌名预算：头顶与常驻状态共用同一个槽位，前缀「♪ 正在听：」由客户端拼接，
 * 这里只管歌名本体。12 显示宽 = 6 个汉字，整行含前缀不超过约 24 显示宽。
 */
export const MAX_MUSIC_CHARS = 24;
/** 歌名字节上限：留足 emoji 与全角标点，同时远小于尾段 u8 长度字段 */
export const MAX_MUSIC_BYTES = 64;
export const MAX_MUSIC_DISPLAY_UNITS = 12;
/**
 * SPAWN 尾部的「正在听」扩展段：`[0xf3][len u8][utf8]`。
 *
 * 0xf3 未被任何既有魔数占用（0xff / 0xfe / 0xfd / 0xfc / 0xfa / 0xf9 / 0xf8 / 0xf6 / 0xf5 / 0xf4），
 * 且 243 大于 MAX_STATUS_BYTES(48)，不可能是合法状态长度；没在听歌时一个字节都不写，
 * 包体与上一版逐字节相同。切歌走独立的 C2S_SET_MUSIC / S2C_MUSIC，不依赖这条尾段。
 */
export const MUSIC_EXTENSION_MAGIC = 0xf3;
/**
 * 状态扩展段的魔数。HELLO 与 SPAWN 都在尾部追加 `[0xff][statusLen u8][status]`，
 * 旧解码器读到 0xff 会按「未知版本」整段忽略（RESUME_VERSION 恒为 1，永不撞车）。
 */
export const STATUS_EXTENSION_MAGIC = 0xff;
/**
 * SPAWN 尾部的「已在线秒数」扩展段：`[0xfe][onlineSec u32 小端]`。
 *
 * 0xfe 大于 MAX_STATUS_BYTES（48），不可能是合法状态长度，所以可以紧跟在可选状态段
 * 之后按首字节窥视。没有这一段的旧服务端包与上一版逐字节相同；旧解码器读完状态后
 * 不校验尾部，且状态长度超出剩余字节时会回退空串，天然忽略这 5 字节。
 */
export const ONLINE_EXTENSION_MAGIC = 0xfe;
export const ONLINE_EXTENSION_BYTES = 5;
/**
 * HELLO / SPAWN 尾部的「考勤摘要」扩展段：`[0xfc][len u8][payload]`。
 *
 * 0xfc 大于 MAX_STATUS_BYTES（48），也不会与 0xfe / 0xfd / 0xff 撞车；
 * 段永远追加在最后，旧解码器读完已知段就停止，天然忽略。
 * 补报走独立的 C2S_CAREER / S2C_CAREER，不依赖这条尾部段。
 */
export const CAREER_EXTENSION_MAGIC = 0xfc;
/**
 * HELLO 尾部的「上次会话已在线秒数」段：`[0xfa][sec u32 小端]`。
 *
 * 0xfa 既不是任何已知魔数（0xff / 0xfe / 0xfd / 0xfc / 0xfb 都已占用），
 * 也大于 MAX_STATUS_BYTES(48)，不可能是合法状态长度；段永远追加在最后，
 * 旧服务端读完已知段就停止，天然忽略。重连续算会话时长全靠这一段。
 */
export const SESSION_EXTENSION_MAGIC = 0xfa;
/** 会话段总字节数：魔数 1 + u32 4 */
export const SESSION_EXTENSION_BYTES = 5;
/**
 * WELCOME 尾部的「服务端采信的会话秒数」回显：`[0xf9][sec u32]`。
 *
 * 写在可选格式字节之后：旧客户端先读到格式字节（1）就停，
 * 既不会把会话段当成格式，也不会因为多出 5 字节而错位。
 */
export const WELCOME_SESSION_MAGIC = 0xf9;
export const WELCOME_SESSION_BYTES = 5;
/**
 * HELLO 尾部的「匿名设备号」段：`[0xf8][deviceId 8 字节]`。
 *
 * 0xf8 比 0xf9 再小一档，同样大于 MAX_STATUS_BYTES(48)，不可能是合法状态长度；
 * 段永远追加在最后，旧解码器与旧服务端读完已知段就停，天然忽略这 9 字节。
 * 设备号只用于把匿名档案聚合同一台浏览器，不做账号、不进准入判定。
 */
export const DEVICE_EXTENSION_MAGIC = 0xf8;
/** 设备段总字节数：魔数 1 + 8 字节二进制设备号 */
export const DEVICE_EXTENSION_BYTES = 9;
/** WELCOME 尾部的「创始 VIP」标记：`[0xf6][flags u8]` */
export const WELCOME_VIP_MAGIC = 0xf6;
export const WELCOME_VIP_BYTES = 2;
/** SPAWN 尾部的「创始 VIP」标记：`[0xf5][flags u8]`（仅 VIP 才写） */
export const VIP_EXTENSION_MAGIC = 0xf5;
export const VIP_EXTENSION_BYTES = 2;
/** SPAWN 尾部的「公开唯一用户 ID」段：`[0xf4][8 ASCII bytes]` */
export const UID_EXTENSION_MAGIC = 0xf4;
export const UID_EXTENSION_BYTES = 9;
/**
 * S2C_PONG 尾部的服务器时钟段：`[serverSec u32][tzOffsetMin i16]`。
 *
 * 心跳本来就是 1Hz，等于免费拿到 1Hz 的服务器时间样本；旧客户端读完 timestamp
 * 就停，多出的 6 字节天然忽略。秒级 epoch 到 2106 年才回绕，比毫秒多活 68 年。
 */
export const PONG_CLOCK_BYTES = 6;
/**
 * 会话续算上限：一天。
 *
 * 客户端上报的续算秒数只影响展示型的在岗榜，但虚报一整天也能霸榜，
 * 所以服务端取 min(上报值, 一天, 进程已运行秒数) —— 进程重启后旧值自然失效。
 */
export const SESSION_CARRY_MAX_SEC = 86_400;
/** 补报间隔：摘要是展示数据，20 秒足够跟上今日/本周工时的变化（服务端限频 10s） */
export const CAREER_REPORT_INTERVAL_MS = 20_000;
/** 补报限频：服务端按连接维度收口，防止伪造包把广播当放大器 */
export const CAREER_UPDATE_INTERVAL_MS = 10_000;
export const MAX_PACKET_BYTES = 2048;
/**
 * 与 `MAX_ENTITY_ID` 对齐：统一 u16 实体 ID，支持最多 65,535 个同时在线/NPC 实体。
 */
export const MAX_ENTITIES = 65535;

/** 移动包固定长度：op(1) + id(2) + x(2) + y(2) + state(1) = 8 字节基础版本
 *  新版本添加：sequence(2) + timestamp(4) = 14 字节总长
 *  兼容性：server 需处理两种长度
 */
export const MOVE_PACKET_BYTES = 8;
export const MOVE_PACKET_WITH_TIMING_BYTES = 14;
/** 同步包内每条实体增量：entityId(u16) + qx(u16) + qy(u16) + state(u8) = 7 字节定长 */
export const SYNC_ENTRY_BYTES = 7;
/** 同步条目 id 的位宽上限：u16 */
export const MAX_ENTITY_ID = 0xffff;
/** 同步包头部：op(1) + tick(4) + count(2) */
export const SYNC_HEADER_BYTES = 7;
/**
 * 历史 HELLO 尾部的能力段魔数：`[0xfd][format]`。
 * 保留常量仅用于在 `decodeHello` 中安全跳过旧客户端可能残留的 2 字节尾段。
 */
export const SYNC_CAPABILITY_MAGIC = 0xfd;
/**
 * 外观压缩后固定长度：
 * [0] species | [1..22] 11×u16 RGB565 | [23..26] parts | [27..30] 配件索引 | [31] reserved
 */
export const APPEARANCE_BYTES = 32;

/**
 * HELLO 尾部可选的恢复段：`[version u8][x u16][y u16][state u8][seatId u16]`。
 *
 * 不带这一段的帧长与旧版完全一致（压测机器人、旧客户端走原路径），
 * 解码端按「剩余字节数」判断，不需要任何版本协商包。
 */
export const RESUME_VERSION = 1;
export const RESUME_BYTES = 8;

/**
 * 排队快照：op(1) + ticket(4) + position(2) + length(2) + etaSec(2) + capacity(2)
 *          + dominant(1) + utilizationPermille(2)
 */
export const QUEUE_STATUS_BYTES = 16;
/** 发泄结算：op(1) + attackerId(2) + targetId(2) + x(2) + y(2) */
export const VENT_PACKET_BYTES = 9;
/** 发泄命中追加 flags：普通发泄保持 9 字节，旧客户端无需理解这一字节 */
export const VENT_PACKET_WITH_FLAGS_BYTES = 10;

/** 小黑屋处置包：op(1) + entityId(2) + phase(1) + flags(1) + seconds(2) + guardId(2) */
export const JAIL_PACKET_BYTES = 9;
/** 救护车同步：op(1) + id(1) + state(1) + x(2) + y(2) + flags(1) */
export const AMBULANCE_PACKET_BYTES = 8;
/** 伤员状态：op(1) + entityId(2) + state(1) + seconds(2) */
export const PATIENT_PACKET_BYTES = 6;
/** 排队拒绝：op(1) + reason(1) */
export const QUEUE_REJECT_BYTES = 2;
/** 聊天拒绝：op(1) + reason(1)，与排队拒绝同构 */
export const CHAT_REJECT_BYTES = 2;
/** 区域在场人数：op(1) + corporate(2) + service(2) + plaza(2) */
export const REGION_POPULATION_BYTES = 7;

/**
 * 聊天历史：服务端进程内环形缓冲，不落盘、不接库。
 *
 * 条数与时长双上限——条数管内存（200 × 约 540B ≈ 108KB 恒定），
 * 时长管「重开标签页看到一小时前的话」这种失真。
 */
export const CHAT_HISTORY_CAPACITY = 300;
export const CHAT_HISTORY_TTL_MS = 24 * 60 * 60 * 1000;
/** 首屏补发与每次上翻的条数：一页一包，铺满桌面聊天窗并对齐分页上限 */
export const CHAT_HISTORY_PAGE_SIZE = 20;
/** 单次请求允许的最大页长：客户端传什么都不能改大服务端的下行预算 */
export const CHAT_HISTORY_MAX_PAGE = 30;
/**
 * 单个历史包的下行预算。历史会走 `transport.send` 的出口计量并影响准入带宽水位，
 * 所以一页装不下就截断并置 `HasMore`，不引入分包协议。
 */
export const CHAT_HISTORY_PACKET_BUDGET = 2048;
/** 上翻请求的最小间隔：滚动抖动不应该把服务端刷穿 */
export const CHAT_HISTORY_REQUEST_INTERVAL_MS = 500;

/** 历史包 flags：位标记而不是枚举，将来加「按类型过滤」不用再开新包 */
export const CHAT_HISTORY_FLAG = {
  /** 首屏快照：客户端整表替换，而不是往现有列表前插 */
  Replace: 1,
  /** 本页之外还有更早的消息 */
  HasMore: 2,
} as const;
/** 排队位次推送间隔（毫秒）；排队者零广播，只有这一条心跳包 */
export const QUEUE_STATUS_INTERVAL_MS = 1000;

export const DIRECTION = {
  Down: 0,
  Left: 1,
  Right: 2,
  Up: 3,
} as const;

/**
 * 基础姿态只有四种。发泄与跳跃不是姿态，而是 state 字节里的两个一次性标志位
 * （bit6 / bit7）：它们与姿态正交，播完自然回到原姿势，不需要服务端记忆与回滚。
 */
export const POSE = {
  Idle: 0,
  Walk: 1,
  Sit: 2,
  Lie: 3,
} as const;

export type Direction = (typeof DIRECTION)[keyof typeof DIRECTION];
export type Pose = (typeof POSE)[keyof typeof POSE];

/**
 * 动作：坐 / 躺 / 起身 / 蹦迪舞步。发泄与跳随 move 包上行。
 * Sit 在附近有空闲座位时入座，否则落地坐；Stand 释放座位并回到站立。
 */
export const ACTION = {
  Sit: 0,
  Lie: 1,
  Stand: 2,
  Dance1: 3,
  Dance2: 4,
  Dance3: 5,
  DanceStop: 6,
} as const;

/** 夜店专属抽象舞步的最长持续时间（毫秒）：超时或离开夜店/移动自动停舞 */
export const DANCE_DURATION_MS = 60_000;

/**
 * 发泄（Vent）：出招者前方扇形的判定区。
 *
 * 64px 约等于两个身位——够到「贴在面前」的人，但站在工位另一侧不该被创飞；
 * 合计 60°（±30°）把判定收成一条朝着正前方的楔形，侧后方的人不受影响。
 * 客户端「点击相邻玩家」的范围检查与服务端命中判定共用同一组常量。
 */
export const VENT_RANGE_PX = 64;
export const VENT_HALF_ANGLE_DEG = 30;
/** 击退距离：32px 正好推出一个身位，撞墙时由碰撞求解器自然衰减 */
export const VENT_KNOCKBACK_PX = 32;
/**
 * 倒地硬直：期间无法起身、无法移动。
 * 1.5s 足够旁观者看清「他躺了」，又不至于让人以为掉线。
 */
export const VENT_STUN_MS = 1500;
/**
 * 两次结算之间的最小间隔。
 *
 * 客户端把 vent 位保持一整个播放窗口（440ms），20Hz 上行会在窗口内重复上报；
 * 服务端必须靠这道闸门把「持续为真」收敛成「一次结算」，顺便挡住连点刷屏。
 */
export const VENT_COOLDOWN_MS = 700;

/**
 * 打人冷却：固定基础冷却 × Buff 乘子，最低 420ms。
 *
 * 原属经济/属性成长系统，收缩后属性升级已删除，只留基础冷却与 Buff 乘子。
 */
export function effectiveVentCooldownMs(_atkSpeedLv = 0, cdMul = 1): number {
  const mul = Number.isFinite(cdMul) && cdMul > 0 ? cdMul : 1;
  return Math.max(420, Math.round(VENT_COOLDOWN_MS * mul));
}

/**
 * 交互距离门的服务端额外余量：包在网络上飞半个 RTT，不能用半径当硬门。
 *
 * 场所热区已下线，但急救站咖啡位与入座校验仍按「客户端半径 + 本余量」放行。
 */
export const HOTSPOT_SERVER_SLACK = 240;

/** 夜班判定：园区本地 21:00–06:00。`hour` 是 0–23 的服务端本地小时 */
export function isNightShift(hour: number): boolean {
  if (!Number.isFinite(hour)) return false;
  return hour >= 21 || hour < 6;
}

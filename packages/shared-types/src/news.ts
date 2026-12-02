/**
 * 广场新闻板的同构契约。
 *
 * 只有「服务器抓回来的一批头条」这一件事：主线程取到后同时喂给
 * HTML 面板与渲染线程的牌面走字层，两边读同一份字段，不再各自解析。
 *
 * 纯类型 + 常量，禁止引入 React / DOM / Node 依赖。
 */

/** 一条头条：标题给人看，keyword 给必应搜索用 */
export interface NewsFeedItem {
  /** 稳定 id：由来源与发布时间派生，列表 diff 与 React key 共用 */
  readonly id: string;
  readonly title: string;
  /** 清洗后的搜索关键词：去站点前后缀、去引号与多余空白 */
  readonly keyword: string;
  /** 来源名，例如「IT之家」或「中新网」 */
  readonly source: string;
  /** 发布时间（毫秒时间戳） */
  readonly publishedAt: number;
}

/**
 * 一次刷新的完整结果。
 *
 * 上游全部失效时 `items` 必为空且 `unavailable` 为 true：**不生成任何虚构头条**，
 * 面板与牌面据此显示离线态，而不是退化成假内容或一直转圈的骨架。
 */
export interface NewsFeed {
  readonly items: readonly NewsFeedItem[];
  /** 这一批是什么时候取到的 */
  readonly fetchedAt: number;
  /** 下一次该来取的时刻：客户端按它定时，不用自己算一个小时 */
  readonly nextRefreshAt: number;
  /** 上游新闻源全部失效：为 true 时 items 必为空 */
  readonly unavailable: boolean;
}

/** 刷新周期：一小时 */
export const NEWS_REFRESH_MS = 60 * 60 * 1000;

/** 不可用后的恢复窗口：比正常刷新周期短得多，上游恢复能尽快回正 */
export const NEWS_RETRY_MS = 5 * 60 * 1000;

/** 一批最多多少条：面板列表与走字轮播共用同一上限 */
export const NEWS_MAX_ITEMS = 12;

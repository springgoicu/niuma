/**
 * 座位组判定（原 入座类玩法共享判定）。
 *
 * 热区表已随场所玩法下线，`hotspotRequiresSeat` / `seatMatchesHotspot` 一并删除；
 * 座位组字段与 `seatInGroup` 保留，用于「同一排座位」的本地演出归属判断。
 */

import { seatById } from './layout';

/** 座位是否属于某个座位组；seatId 为 0 或越界时返回 false */
export function seatInGroup(seatId: number, group: string): boolean {
  if (!Number.isInteger(seatId) || seatId <= 0) return false;
  return seatById(seatId)?.group === group;
}

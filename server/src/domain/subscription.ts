import type { RaceEvent, SubscriptionFilter } from './types.js';

/**
 * 判断一个事件是否命中订阅过滤谓词。
 * 规则：未指定的维度视为「不限制」（匹配任意值）；指定的维度必须精确相等。
 * 这是 R7 / FR3.5 的核心：服务端在此处过滤，保证消费者只收到订阅范围内的数据。
 */
export function matchesSubscription(
  event: RaceEvent,
  filter: SubscriptionFilter,
): boolean {
  if (filter.eventTypes.length > 0 && !filter.eventTypes.includes(event.type)) {
    return false;
  }
  if (filter.sessionKey !== undefined && event.sessionKey !== filter.sessionKey) {
    return false;
  }
  if (filter.meetingKey !== undefined && event.meetingKey !== filter.meetingKey) {
    return false;
  }
  if (filter.driverNumber !== undefined && event.driverNumber !== filter.driverNumber) {
    return false;
  }
  return true;
}

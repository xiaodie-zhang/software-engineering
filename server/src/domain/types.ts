// 统一事件信封：所有数据源（OpenF1 历史 / 回放 / 可选直播）都归一化到这个形状，
// 下游（持久化、订阅匹配、实时分发）只依赖这一个契约，从而支持新数据源接入（G5）。

export type EventType =
  | 'telemetry' // car_data: speed, throttle, brake, rpm, gear, drs
  | 'location' // 赛道位置 x/y/z
  | 'lap' // 圈速 + 分段
  | 'position' // 排名
  | 'pit' // 进站
  | 'weather' // 天气
  | 'race_control'; // 红旗/安全车/赛事控制事件

export const ALL_EVENT_TYPES: EventType[] = [
  'telemetry',
  'location',
  'lap',
  'position',
  'pit',
  'weather',
  'race_control',
];

export interface RaceEvent {
  type: EventType;
  sessionKey: number;
  meetingKey: number;
  /** 车手编号；天气/赛事控制等与车手无关的事件为 null */
  driverNumber: number | null;
  /** 事件发生时刻，epoch 毫秒 */
  timestamp: number;
  /** 类型相关的载荷，由归一化器按类型填充 */
  data: Record<string, number | string | null>;
}

export type OwnerType = 'user' | 'api_key';

export interface SubscriptionFilter {
  /** 感兴趣的事件类型；空数组 = 全部类型 */
  eventTypes: EventType[];
  sessionKey?: number;
  meetingKey?: number;
  driverNumber?: number;
}

export interface Subscription {
  id: string;
  ownerType: OwnerType;
  ownerId: string;
  label?: string;
  filter: SubscriptionFilter;
  createdAt: number;
}

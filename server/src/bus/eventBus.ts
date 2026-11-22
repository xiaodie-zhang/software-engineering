import type { EventType, RaceEvent, SubscriptionFilter } from '../domain/types.js';
import { matchesSubscription } from '../domain/subscription.js';

export interface Subscriber {
  id: string;
  filter: SubscriptionFilter;
  send: (event: RaceEvent) => void;
}

/**
 * 进程内 pub/sub 总线：按事件类型建立索引，服务端做订阅匹配，
 * 只把事件推给命中过滤谓词的订阅者（R7 / FR3.5）。
 * 生产环境可整体替换为 Redis/NATS 等 broker（见 docs/architecture.md）。
 */
export class EventBus {
  private readonly subscribers = new Map<string, Subscriber>();
  private readonly byType = new Map<EventType, Set<string>>();

  subscribe(sub: Subscriber): void {
    this.subscribers.set(sub.id, sub);
    const types: EventType[] = sub.filter.eventTypes.length > 0
      ? sub.filter.eventTypes
      : (['telemetry', 'location', 'lap', 'position', 'pit', 'weather', 'race_control'] as EventType[]);
    for (const t of types) {
      let set = this.byType.get(t);
      if (!set) {
        set = new Set();
        this.byType.set(t, set);
      }
      set.add(sub.id);
    }
  }

  unsubscribe(id: string): void {
    if (!this.subscribers.delete(id)) return;
    for (const set of this.byType.values()) set.delete(id);
  }

  /** 发布一个事件，返回实际投递的订阅者数量。 */
  publish(event: RaceEvent): number {
    const candidates = this.byType.get(event.type);
    if (!candidates) return 0;
    let delivered = 0;
    for (const id of candidates) {
      const sub = this.subscribers.get(id);
      if (sub && matchesSubscription(event, sub.filter)) {
        sub.send(event);
        delivered++;
      }
    }
    return delivered;
  }

  get subscriberCount(): number {
    return this.subscribers.size;
  }
}

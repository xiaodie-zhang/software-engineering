import { describe, expect, it } from 'vitest';
import { EventBus } from './eventBus.js';
import type { RaceEvent, SubscriptionFilter } from '../domain/types.js';

function makeEvent(overrides: Partial<RaceEvent> = {}): RaceEvent {
  return {
    type: 'telemetry',
    sessionKey: 100,
    meetingKey: 10,
    driverNumber: 44,
    timestamp: 1_700_000_000_000,
    data: { speed: 300 },
    ...overrides,
  };
}

function spy() {
  const got: RaceEvent[] = [];
  return { got, send: (e: RaceEvent) => got.push(e) };
}

describe('EventBus', () => {
  it('只把事件推送给命中的订阅者（R7 的核心）', () => {
    const bus = new EventBus();
    const a = spy();
    const b = spy();
    const filterA: SubscriptionFilter = { eventTypes: ['telemetry'], driverNumber: 44 };
    const filterB: SubscriptionFilter = { eventTypes: ['weather'] };
    bus.subscribe({ id: 'a', filter: filterA, send: a.send });
    bus.subscribe({ id: 'b', filter: filterB, send: b.send });

    expect(bus.publish(makeEvent({ type: 'telemetry', driverNumber: 44 }))).toBe(1);
    expect(a.got).toHaveLength(1);
    expect(b.got).toHaveLength(0);

    bus.publish(makeEvent({ type: 'telemetry', driverNumber: 1 }));
    expect(a.got).toHaveLength(1); // 车手不匹配，不再收到

    bus.publish(makeEvent({ type: 'weather', driverNumber: null }));
    expect(b.got).toHaveLength(1);
    expect(a.got).toHaveLength(1);
  });

  it('退订后不再收到事件', () => {
    const bus = new EventBus();
    const a = spy();
    bus.subscribe({ id: 'a', filter: { eventTypes: [] }, send: a.send });
    bus.publish(makeEvent());
    expect(a.got).toHaveLength(1);
    bus.unsubscribe('a');
    bus.publish(makeEvent());
    expect(a.got).toHaveLength(1);
  });

  it('同一订阅者可以多次注册不同过滤条件', () => {
    const bus = new EventBus();
    const s = spy();
    bus.subscribe({ id: 'x:1', filter: { eventTypes: ['weather'] }, send: s.send });
    bus.subscribe({ id: 'x:2', filter: { eventTypes: ['race_control'] }, send: s.send });

    bus.publish(makeEvent({ type: 'weather', driverNumber: null }));
    bus.publish(makeEvent({ type: 'race_control', driverNumber: null }));
    bus.publish(makeEvent({ type: 'telemetry' }));
    expect(s.got.map((e) => e.type)).toEqual(['weather', 'race_control']);
  });

  it('无订阅者时 publish 返回 0', () => {
    const bus = new EventBus();
    expect(bus.publish(makeEvent())).toBe(0);
  });
});

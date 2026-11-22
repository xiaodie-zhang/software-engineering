import { describe, expect, it } from 'vitest';
import { matchesSubscription } from './subscription.js';
import type { RaceEvent, SubscriptionFilter } from './types.js';

const baseEvent: RaceEvent = {
  type: 'telemetry',
  sessionKey: 100,
  meetingKey: 10,
  driverNumber: 44,
  timestamp: 1_700_000_000_000,
  data: { speed: 300 },
};

function event(overrides: Partial<RaceEvent>): RaceEvent {
  return { ...baseEvent, ...overrides };
}

describe('matchesSubscription', () => {
  it('空 eventTypes 匹配该会话的所有类型事件', () => {
    const filter: SubscriptionFilter = { eventTypes: [] };
    expect(matchesSubscription(event({}), filter)).toBe(true);
    expect(matchesSubscription(event({ type: 'weather', driverNumber: null }), filter)).toBe(true);
  });

  it('按事件类型过滤', () => {
    const filter: SubscriptionFilter = { eventTypes: ['weather', 'race_control'] };
    expect(matchesSubscription(event({ type: 'weather', driverNumber: null }), filter)).toBe(true);
    expect(matchesSubscription(event({ type: 'telemetry' }), filter)).toBe(false);
  });

  it('按 sessionKey 过滤', () => {
    const filter: SubscriptionFilter = { eventTypes: [], sessionKey: 100 };
    expect(matchesSubscription(event({ sessionKey: 100 }), filter)).toBe(true);
    expect(matchesSubscription(event({ sessionKey: 999 }), filter)).toBe(false);
  });

  it('按 meetingKey 过滤', () => {
    const filter: SubscriptionFilter = { eventTypes: [], meetingKey: 10 };
    expect(matchesSubscription(event({ meetingKey: 10 }), filter)).toBe(true);
    expect(matchesSubscription(event({ meetingKey: 11 }), filter)).toBe(false);
  });

  it('按 driverNumber 过滤，且 null 车手事件不匹配指定了车手的订阅', () => {
    const filter: SubscriptionFilter = { eventTypes: [], driverNumber: 44 };
    expect(matchesSubscription(event({ driverNumber: 44 }), filter)).toBe(true);
    expect(matchesSubscription(event({ driverNumber: 1 }), filter)).toBe(false);
    expect(matchesSubscription(event({ type: 'weather', driverNumber: null }), filter)).toBe(false);
  });

  it('组合多个维度时全部满足才匹配', () => {
    const filter: SubscriptionFilter = {
      eventTypes: ['telemetry'],
      sessionKey: 100,
      meetingKey: 10,
      driverNumber: 44,
    };
    expect(matchesSubscription(event({}), filter)).toBe(true);
    expect(matchesSubscription(event({ type: 'lap' }), filter)).toBe(false);
    expect(matchesSubscription(event({ sessionKey: 101 }), filter)).toBe(false);
    expect(matchesSubscription(event({ driverNumber: 63 }), filter)).toBe(false);
  });

  it('天气/赛事控制事件（无车手）能被不指定车手的订阅匹配', () => {
    const filter: SubscriptionFilter = { eventTypes: ['weather'] };
    expect(matchesSubscription(event({ type: 'weather', driverNumber: null }), filter)).toBe(true);
  });
});

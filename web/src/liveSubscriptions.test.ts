import { describe, expect, it } from 'vitest';
import { deriveDisplayDriver, describeFilter, displayDriverLabel, isFilterCompatible } from './liveSubscriptions';

describe('describeFilter', () => {
  it('列出事件类型与车手', () => {
    expect(describeFilter({ eventTypes: ['telemetry'], driverNumber: 44 })).toBe('遥测 · 车手 #44');
  });

  it('空事件类型显示全部类型', () => {
    expect(describeFilter({ eventTypes: [] })).toBe('全部类型');
  });

  it('带 session 时按顺序拼接', () => {
    expect(describeFilter({ eventTypes: ['weather', 'race_control'], sessionKey: 9999 })).toBe(
      '天气、赛事事件 · session 9999',
    );
  });
});

describe('isFilterCompatible', () => {
  it('不限定 session 的订阅总是兼容', () => {
    expect(isFilterCompatible({ eventTypes: ['telemetry'] }, 5)).toBe(true);
  });

  it('限定当前 session 时兼容', () => {
    expect(isFilterCompatible({ eventTypes: ['telemetry'], sessionKey: 5 }, 5)).toBe(true);
  });

  it('限定其它 session 时不兼容', () => {
    expect(isFilterCompatible({ eventTypes: ['telemetry'], sessionKey: 6 }, 5)).toBe(false);
  });

  it('当前没有选中 session 时，限定 session 的订阅不兼容', () => {
    expect(isFilterCompatible({ eventTypes: ['telemetry'], sessionKey: 5 }, null)).toBe(false);
  });
});

describe('deriveDisplayDriver', () => {
  it('返回首个限定车手的遥测订阅车手', () => {
    expect(
      deriveDisplayDriver([
        { eventTypes: ['weather'], driverNumber: 1 },
        { eventTypes: ['telemetry'], driverNumber: 44 },
      ]),
    ).toBe(44);
  });

  it('没有限定车手的遥测订阅时返回 null', () => {
    expect(deriveDisplayDriver([{ eventTypes: ['telemetry'] }])).toBeNull();
  });

  it('多个车手的遥测订阅时取第一个', () => {
    expect(
      deriveDisplayDriver([
        { eventTypes: ['telemetry'], driverNumber: 1 },
        { eventTypes: ['telemetry'], driverNumber: 44 },
      ]),
    ).toBe(1);
  });
});

describe('displayDriverLabel', () => {
  it('限定车手的遥测订阅显示车手号', () => {
    expect(displayDriverLabel([{ eventTypes: ['telemetry'], driverNumber: 1 }])).toBe('车手 #1');
  });

  it('不限定车手的遥测订阅显示全部车手', () => {
    expect(displayDriverLabel([{ eventTypes: ['telemetry'] }])).toBe('全部车手');
  });

  it('没有遥测订阅时不显示标签', () => {
    expect(displayDriverLabel([{ eventTypes: ['weather', 'race_control'] }])).toBeNull();
  });

  it('非遥测订阅里的车手号不算数', () => {
    expect(displayDriverLabel([{ eventTypes: ['weather'], driverNumber: 1 }])).toBeNull();
  });
});

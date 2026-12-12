import { describe, expect, it } from 'vitest';
import { en, zh } from './messages';
import { translate } from './store';

describe('messages', () => {
  it('zh 的每个键在 en 中都有非空文案', () => {
    for (const key of Object.keys(zh) as (keyof typeof zh)[]) {
      expect(en[key], key).toBeTruthy();
    }
  });

  it('默认英文的标题与导航', () => {
    expect(en['app.title']).toBe('RacePulse · Live F1 Data');
    expect(en['nav.history']).toBe('History');
    expect(zh['nav.history']).toBe('历史查询');
  });

  it('插值替换 {name}', () => {
    expect(translate('en', 'common.driverNumber', { n: 44 })).toContain('44');
    expect(translate('zh', 'common.driverNumber', { n: 44 })).toContain('44');
  });
});

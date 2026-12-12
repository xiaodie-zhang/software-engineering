import { describe, expect, it } from 'vitest';
import { flagVisual } from './raceFlags';

describe('flagVisual', () => {
  it('绿旗', () => {
    expect(flagVisual('GREEN', 'Flag')).toMatchObject({ kind: 'green', labelKey: 'flag.green' });
  });

  it('黄旗与双黄旗', () => {
    expect(flagVisual('YELLOW', 'Flag')).toMatchObject({ kind: 'yellow', labelKey: 'flag.yellow' });
    expect(flagVisual('DOUBLE YELLOW', 'Flag')).toMatchObject({ kind: 'yellow', labelKey: 'flag.doubleYellow' });
  });

  it('红旗与蓝旗', () => {
    expect(flagVisual('RED', 'Flag')).toMatchObject({ kind: 'red', labelKey: 'flag.red' });
    expect(flagVisual('BLUE', 'Flag')).toMatchObject({ kind: 'blue', labelKey: 'flag.blue' });
  });

  it('赛道清空', () => {
    expect(flagVisual('CLEAR', 'Flag')).toMatchObject({ kind: 'green', labelKey: 'flag.clear' });
  });

  it('格子旗与黑白旗', () => {
    expect(flagVisual('CHEQUERED', 'Flag')).toMatchObject({ kind: 'checkered', labelKey: 'flag.checkered' });
    expect(flagVisual('BLACK AND WHITE', 'Flag')).toMatchObject({ kind: 'black-white', labelKey: 'flag.blackWhite' });
  });

  it('大小写与空白归一化', () => {
    expect(flagVisual('  green ', 'Flag')).toMatchObject({ kind: 'green' });
  });

  it('没有旗帜时不返回标签键', () => {
    expect(flagVisual(null, 'Drs')).toMatchObject({ kind: 'neutral', labelKey: null });
    expect(flagVisual(null, null)).toMatchObject({ kind: 'neutral', labelKey: null });
  });
});

import { describe, expect, it } from 'vitest';
import { flagVisual } from './raceFlags';

describe('flagVisual', () => {
  it('绿旗', () => {
    expect(flagVisual('GREEN', 'Flag')).toMatchObject({ kind: 'green', label: '绿旗' });
  });

  it('黄旗与双黄旗', () => {
    expect(flagVisual('YELLOW', 'Flag')).toMatchObject({ kind: 'yellow', label: '黄旗' });
    expect(flagVisual('DOUBLE YELLOW', 'Flag')).toMatchObject({ kind: 'yellow', label: '双黄旗' });
  });

  it('红旗与蓝旗', () => {
    expect(flagVisual('RED', 'Flag')).toMatchObject({ kind: 'red', label: '红旗' });
    expect(flagVisual('BLUE', 'Flag')).toMatchObject({ kind: 'blue', label: '蓝旗' });
  });

  it('赛道清空', () => {
    expect(flagVisual('CLEAR', 'Flag')).toMatchObject({ kind: 'green', label: '赛道已清空' });
  });

  it('格子旗与黑白旗', () => {
    expect(flagVisual('CHEQUERED', 'Flag')).toMatchObject({ kind: 'checkered', label: '格子旗' });
    expect(flagVisual('BLACK AND WHITE', 'Flag')).toMatchObject({ kind: 'black-white', label: '黑白旗' });
  });

  it('大小写与空白归一化', () => {
    expect(flagVisual('  green ', 'Flag')).toMatchObject({ kind: 'green' });
  });

  it('没有旗帜时回退到类别', () => {
    expect(flagVisual(null, 'Drs')).toMatchObject({ kind: 'neutral', label: 'Drs' });
    expect(flagVisual(null, null)).toMatchObject({ kind: 'neutral', label: '赛事事件' });
  });
});

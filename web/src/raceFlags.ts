export type FlagKind = 'green' | 'yellow' | 'red' | 'blue' | 'checkered' | 'black-white' | 'neutral';

export interface FlagVisual {
  kind: FlagKind;
  color: string;
  label: string;
}

/**
 * 把 OpenF1 的 flag / category 映射成前端展示用的颜色与无障碍标签。
 * 没有旗帜的赛事事件（DRS / CarEvent / SessionStatus 等）回退到类别。
 */
export function flagVisual(flag: string | null | undefined, category: string | null | undefined): FlagVisual {
  const f = (flag ?? '').trim().toUpperCase();
  switch (f) {
    case 'GREEN':
      return { kind: 'green', color: '#00c853', label: '绿旗' };
    case 'YELLOW':
      return { kind: 'yellow', color: '#f5b301', label: '黄旗' };
    case 'DOUBLE YELLOW':
      return { kind: 'yellow', color: '#f5b301', label: '双黄旗' };
    case 'RED':
      return { kind: 'red', color: '#e10600', label: '红旗' };
    case 'BLUE':
      return { kind: 'blue', color: '#2e9bff', label: '蓝旗' };
    case 'CLEAR':
      return { kind: 'green', color: '#00c853', label: '赛道已清空' };
    case 'CHEQUERED':
      return { kind: 'checkered', color: '#e8eaee', label: '格子旗' };
    case 'BLACK AND WHITE':
      return { kind: 'black-white', color: '#e8eaee', label: '黑白旗' };
    default:
      return { kind: 'neutral', color: '#9aa1ac', label: (category ?? '').trim() || '赛事事件' };
  }
}

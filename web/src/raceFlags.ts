import type { MessageKey } from './i18n/messages';

export type FlagKind = 'green' | 'yellow' | 'red' | 'blue' | 'checkered' | 'black-white' | 'neutral';

export interface FlagVisual {
  kind: FlagKind;
  color: string;
  labelKey: MessageKey | null;
}

/**
 * 把 OpenF1 的 flag / category 映射成前端展示用的颜色与文案键。
 * 没有旗帜的赛事事件（DRS / CarEvent / SessionStatus 等）回退到类别。
 */
export function flagVisual(flag: string | null | undefined, category: string | null | undefined): FlagVisual {
  const f = (flag ?? '').trim().toUpperCase();
  switch (f) {
    case 'GREEN':
      return { kind: 'green', color: '#00c853', labelKey: 'flag.green' };
    case 'YELLOW':
      return { kind: 'yellow', color: '#f5b301', labelKey: 'flag.yellow' };
    case 'DOUBLE YELLOW':
      return { kind: 'yellow', color: '#f5b301', labelKey: 'flag.doubleYellow' };
    case 'RED':
      return { kind: 'red', color: '#e10600', labelKey: 'flag.red' };
    case 'BLUE':
      return { kind: 'blue', color: '#2e9bff', labelKey: 'flag.blue' };
    case 'CLEAR':
      return { kind: 'green', color: '#00c853', labelKey: 'flag.clear' };
    case 'CHEQUERED':
      return { kind: 'checkered', color: '#e8eaee', labelKey: 'flag.checkered' };
    case 'BLACK AND WHITE':
      return { kind: 'black-white', color: '#e8eaee', labelKey: 'flag.blackWhite' };
    default:
      return { kind: 'neutral', color: '#9aa1ac', labelKey: null };
  }
}

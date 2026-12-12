import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyTheme, loadTheme } from './store';

afterEach(() => vi.unstubAllGlobals());

describe('theme store', () => {
  it('没有 localStorage 时默认 dark', () => {
    expect(loadTheme()).toBe('dark');
  });

  it('读取已保存的 light / dark，忽略非法值', () => {
    vi.stubGlobal('localStorage', { getItem: () => 'light', setItem: () => {} });
    expect(loadTheme()).toBe('light');

    vi.stubGlobal('localStorage', { getItem: () => 'sepia', setItem: () => {} });
    expect(loadTheme()).toBe('dark');
  });

  it('applyTheme 设置 html data-theme 并持久化', () => {
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', { getItem: () => null, setItem });
    const dataset: Record<string, string> = {};
    vi.stubGlobal('document', { documentElement: { dataset } });

    applyTheme('light');

    expect(dataset.theme).toBe('light');
    expect(setItem).toHaveBeenCalledWith('racepulse_theme', 'light');
  });
});

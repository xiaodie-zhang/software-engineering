import { describe, expect, it } from 'vitest';
import { loadLang } from './store';

describe('language store', () => {
  it('没有 localStorage 时默认英文', () => {
    expect(loadLang()).toBe('en');
  });
});

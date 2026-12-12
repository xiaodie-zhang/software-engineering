import { describe, expect, it } from 'vitest';
import { localizeServerError } from './localizeError';

describe('localizeServerError', () => {
  it('已知 code 在中/英下翻译', () => {
    expect(localizeServerError('AUTH_REQUIRED', '未认证', 'en')).toBe('Please log in first');
    expect(localizeServerError('AUTH_REQUIRED', '未认证', 'zh')).toBe('请先登录');
  });

  it('未知 code 回退原文', () => {
    expect(localizeServerError('SOMETHING_NEW', '服务端原文', 'en')).toBe('服务端原文');
    expect(localizeServerError(undefined, '服务端原文', 'en')).toBe('服务端原文');
  });
});

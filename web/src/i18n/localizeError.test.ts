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

  it('新增的认证错误码在中/英下翻译', () => {
    expect(localizeServerError('EMAIL_TAKEN', 'x', 'zh')).toBe('该邮箱已被注册');
    expect(localizeServerError('EMAIL_TAKEN', 'x', 'en')).toBe('This email is already registered');
    expect(localizeServerError('EMAIL_INVALID', 'x', 'en')).toBe('Invalid email address');
    expect(localizeServerError('PASSWORD_TOO_WEAK', 'x', 'en')).toContain('at least 8 characters');
    expect(localizeServerError('EMAIL_REQUIRED', 'x', 'zh')).toBe('邮箱是登录账号，不能清空；可改为其他邮箱');
    expect(localizeServerError('EMAIL_REQUIRED', 'x', 'en')).toBe(
      'Email is your login and cannot be removed; change it to another address instead',
    );
  });
});

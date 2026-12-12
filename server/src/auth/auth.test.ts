import { describe, expect, it } from 'vitest';
import { isStrongPassword } from './auth.js';

describe('isStrongPassword', () => {
  it('接受 8–128 位且同时含大小写字母和数字的密码', () => {
    expect(isStrongPassword('Race2024')).toBe(true);
    expect(isStrongPassword('A1' + 'a'.repeat(126))).toBe(true); // 128 位
  });

  it('拒绝长度不足、缺字符类别或超长的密码', () => {
    expect(isStrongPassword('Abcdef1')).toBe(false); // 7 位
    expect(isStrongPassword('abcdefg1')).toBe(false); // 缺大写
    expect(isStrongPassword('ABCDEFG1')).toBe(false); // 缺小写
    expect(isStrongPassword('Abcdefgh')).toBe(false); // 缺数字
    expect(isStrongPassword('A1' + 'a'.repeat(127))).toBe(false); // 129 位
    expect(isStrongPassword('')).toBe(false);
  });
});

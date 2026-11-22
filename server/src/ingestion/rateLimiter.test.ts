import { describe, expect, it } from 'vitest';
import { computeWait } from './rateLimiter.js';

describe('computeWait', () => {
  it('无历史、首次请求无需等待', () => {
    expect(computeWait(1_000, -Infinity, 400, [], 30)).toBe(0);
  });

  it('距上次请求已超过最小间隔时无需等待', () => {
    expect(computeWait(1_000, 500, 400, [], 30)).toBe(0);
  });

  it('距上次请求不足最小间隔时补齐等待', () => {
    expect(computeWait(1_000, 700, 400, [], 30)).toBe(400 - (1000 - 700));
  });

  it('分钟历史超过 60 秒的条目被忽略', () => {
    const hits = [1_000, 61_500]; // 61500-1000=60500ms 前，已过期
    expect(computeWait(62_000, -Infinity, 400, hits, 30)).toBe(0);
  });

  it('每分钟达到上限时等待到最早请求满 1 分钟', () => {
    const hits = Array.from({ length: 30 }, (_, i) => 10_000 + i * 1500);
    const now = 10_000 + 29 * 1500 + 100;
    expect(computeWait(now, -Infinity, 400, hits, 30)).toBe(10_000 + 60_000 - now);
  });
});

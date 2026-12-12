import { describe, expect, it } from 'vitest';
import { decideRateLimit } from './publicRateLimit.js';

describe('decideRateLimit', () => {
  it('未达到上限时允许', () => {
    expect(decideRateLimit(1000, [900, 950], 120)).toEqual({ allowed: true, retryAfterMs: 0 });
  });

  it('达到上限时拒绝并给出重试时间', () => {
    const now = 60_000;
    const hits = Array.from({ length: 120 }, (_, i) => now - 30_000 + i * 100);
    const decision = decideRateLimit(now, hits, 120);
    expect(decision.allowed).toBe(false);
    expect(decision.retryAfterMs).toBe(hits[0] + 60_000 - now);
  });

  it('忽略 60 秒之前的命中', () => {
    const now = 120_000;
    const old = Array.from({ length: 200 }, (_, i) => now - 61_000 - i);
    expect(decideRateLimit(now, old, 120)).toEqual({ allowed: true, retryAfterMs: 0 });
  });

  it('不同调用互不影响（纯函数）', () => {
    const full = Array.from({ length: 120 }, (_, i) => 1000 - i);
    expect(decideRateLimit(2000, full, 120).allowed).toBe(false);
    expect(decideRateLimit(2000, [], 120).allowed).toBe(true);
  });
});

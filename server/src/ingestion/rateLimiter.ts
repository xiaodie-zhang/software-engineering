const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * 计算下一次请求需要等待的毫秒数（0 = 立即发送）。纯函数，便于测试。
 * 用「最小请求间隔」约束每秒速率（比滑动窗口更稳健，避免边界处恰好超限），
 * 用「分钟历史」约束每分钟总量。
 */
export function computeWait(
  now: number,
  lastRequestAt: number,
  minIntervalMs: number,
  minuteHits: number[],
  maxPerMinute: number,
): number {
  const recent = minuteHits.filter((t) => now - t < 60_000);
  if (recent.length >= maxPerMinute) {
    return recent[0] + 60_000 - now;
  }
  const sinceLast = now - lastRequestAt;
  if (sinceLast < minIntervalMs) {
    return minIntervalMs - sinceLast;
  }
  return 0;
}

/**
 * 限速器：保证请求间最小间隔（→ 每秒上限），且每分钟不超过上限。
 * OpenF1 免费层 3 req/s、30 req/min → 用 400ms 最小间隔稳在 2.5 req/s 以内。
 */
export class RateLimiter {
  private lastRequestAt = -Infinity;
  private minuteHits: number[] = [];

  constructor(
    private readonly minIntervalMs: number,
    private readonly maxPerMinute: number,
  ) {}

  async acquire(): Promise<void> {
    const now = Date.now();
    const wait = computeWait(now, this.lastRequestAt, this.minIntervalMs, this.minuteHits, this.maxPerMinute);
    if (wait > 0) {
      await sleep(wait);
      return this.acquire();
    }
    const t = Date.now();
    this.lastRequestAt = t;
    this.minuteHits = this.minuteHits.filter((x) => t - x < 60_000);
    this.minuteHits.push(t);
  }
}

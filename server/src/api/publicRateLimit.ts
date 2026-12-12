export interface RateDecision {
  allowed: boolean;
  retryAfterMs: number;
}

/**
 * 按 60 秒滑动窗口判断是否允许请求。hits 按时间升序（最旧在前），
 * 由调用方在允许时追加当前时间。
 */
export function decideRateLimit(now: number, hits: number[], maxPerMinute: number): RateDecision {
  const recent = hits.filter((t) => now - t < 60_000);
  if (recent.length >= maxPerMinute) {
    return { allowed: false, retryAfterMs: recent[0] + 60_000 - now };
  }
  return { allowed: true, retryAfterMs: 0 };
}

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { RateLimiter } from './rateLimiter.js';

export type Param = string | number | undefined;

/**
 * OpenF1 REST 客户端：限速 + 本地缓存。免费层历史数据无需鉴权。
 */
export class OpenF1Client {
  constructor(
    private readonly baseUrl: string,
    private readonly userAgent: string,
    private readonly limiter: RateLimiter,
    private readonly cacheDir: string,
  ) {}

  async get<T = unknown>(endpoint: string, params: Record<string, Param> = {}): Promise<T[]> {
    const qs = Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== '')
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
      .join('&');
    const url = `${this.baseUrl}/${endpoint}${qs ? '?' + qs : ''}`;
    const cacheKey = `${endpoint}__${crypto.createHash('md5').update(qs).digest('hex')}.json`;
    const cachePath = path.join(this.cacheDir, cacheKey);

    if (fs.existsSync(cachePath)) {
      return JSON.parse(fs.readFileSync(cachePath, 'utf8')) as T[];
    }

    await this.limiter.acquire();
    const res = await fetch(url, {
      headers: { 'User-Agent': this.userAgent, Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`OpenF1 /${endpoint}?${qs} → HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
    }
    const data = (await res.json()) as T[];

    fs.mkdirSync(this.cacheDir, { recursive: true });
    fs.writeFileSync(cachePath, JSON.stringify(data));
    return data;
  }
}

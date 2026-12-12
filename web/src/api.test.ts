import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from './api';

afterEach(() => vi.unstubAllGlobals());

function stubFetch() {
  const calls: RequestInit[] = [];
  vi.stubGlobal('localStorage', {
    getItem: () => 'token',
    setItem: () => {},
    removeItem: () => {},
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit) => {
      calls.push(init);
      return { ok: true, json: async () => ({ ok: true }) } as unknown as Response;
    }),
  );
  return calls;
}

describe('api headers', () => {
  it('无 body 的 POST 不发送 JSON Content-Type', async () => {
    const calls = stubFetch();
    await api('/replay/stop', { method: 'POST' });

    const headers = calls[0].headers as Record<string, string>;
    expect(headers['Content-Type']).toBeUndefined();
    expect(headers.Authorization).toBe('Bearer token');
  });

  it('有 body 时发送 JSON Content-Type', async () => {
    const calls = stubFetch();
    await api('/replay/start', { method: 'POST', body: JSON.stringify({ sessionKey: 1 }) });

    const headers = calls[0].headers as Record<string, string>;
    expect(headers['Content-Type']).toBe('application/json');
  });
});

import type { SubscriptionFilter } from './types';

export interface WsMessage {
  type: string;
  [k: string]: unknown;
}

/**
 * 实时 WebSocket 客户端：连接 /ws，通过 subscribe/unsubscribe 声明订阅，
 * 服务端按订阅过滤后只回推命中的事件。
 */
export class LiveClient {
  private ws: WebSocket | null = null;
  private handlers = new Set<(m: WsMessage) => void>();
  private open = false;

  constructor(private readonly token: string) {}

  connect(): void {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    this.ws = new WebSocket(`${proto}://${location.host}/ws?token=${encodeURIComponent(this.token)}`);
    this.ws.onopen = () => {
      this.open = true;
      this.emit({ type: 'open' });
    };
    this.ws.onmessage = (e) => {
      try {
        this.emit(JSON.parse(e.data as string) as WsMessage);
      } catch {
        /* ignore malformed */
      }
    };
    this.ws.onclose = () => {
      this.open = false;
      this.emit({ type: 'closed' });
    };
  }

  onMessage(h: (m: WsMessage) => void): () => void {
    this.handlers.add(h);
    return () => this.handlers.delete(h);
  }

  private emit(m: WsMessage): void {
    for (const h of this.handlers) h(m);
  }

  send(obj: Record<string, unknown>): void {
    if (this.ws && this.open) this.ws.send(JSON.stringify(obj));
  }

  subscribe(filter: SubscriptionFilter): void {
    this.send({ action: 'subscribe', filter });
  }
  subscribeById(subscriptionId: string): void {
    this.send({ action: 'subscribe', subscriptionId });
  }
  unsubscribe(id: string): void {
    this.send({ action: 'unsubscribe', id });
  }
  clear(): void {
    this.send({ action: 'clear' });
  }
  close(): void {
    this.ws?.close();
  }
}

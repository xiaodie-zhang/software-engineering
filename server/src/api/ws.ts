import type { FastifyInstance } from 'fastify';
import type { WebSocket } from 'ws';
import crypto from 'node:crypto';
import { z } from 'zod';
import type { AppContext } from './routes.js';
import { authenticate } from '../auth/auth.js';
import type { SubscriptionFilter } from '../domain/types.js';

const filterSchema = z.object({
  eventTypes: z.array(z.enum(['telemetry', 'location', 'lap', 'position', 'pit', 'weather', 'race_control'])).default([]),
  sessionKey: z.number().int().optional(),
  meetingKey: z.number().int().optional(),
  driverNumber: z.number().int().optional(),
});

type ClientMessage =
  | { action: 'subscribe'; filter: SubscriptionFilter; subscriptionId?: string }
  | { action: 'subscribe'; subscriptionId: string; filter?: SubscriptionFilter }
  | { action: 'unsubscribe'; id: string }
  | { action: 'clear' };

export function registerWs(app: FastifyInstance, ctx: AppContext): void {
  app.get('/ws', { websocket: true }, (socket: WebSocket, req) => {
    const url = new URL(req.url, 'http://localhost');
    const token = url.searchParams.get('token') ?? url.searchParams.get('apiKey') ?? undefined;
    const userId = authenticate(ctx.db, { authorization: token ? `Bearer ${token}` : undefined });
    if (!userId) {
      socket.send(JSON.stringify({ type: 'error', message: '未认证：请提供 ?token=JWT 或 ?apiKey=KEY', code: 'WS_UNAUTHORIZED' }));
      socket.close(4001, 'unauthorized');
      return;
    }

    ctx.sockets.add(socket);
    const active = new Map<string, SubscriptionFilter>();
    // 每个连接的订阅 ID 带上全局唯一的连接前缀，避免跨连接在 EventBus 里按 id 冲突覆盖
    const connId = crypto.randomUUID();
    let seq = 0;
    const nextId = () => `${connId}:${++seq}`;

    function send(obj: Record<string, unknown>): void {
      if (socket.readyState === socket.OPEN) socket.send(JSON.stringify(obj));
    }

    function activate(id: string, filter: SubscriptionFilter): void {
      ctx.bus.subscribe({
        id,
        filter,
        send: (event) => send({ type: 'event', event }),
      });
      active.set(id, filter);
    }

    function dispatch(msg: ClientMessage): void {
      switch (msg.action) {
        case 'subscribe': {
          if (msg.filter) {
            const f = filterSchema.safeParse(msg.filter);
            if (!f.success) return send({ type: 'error', message: '订阅规则不合法', code: 'WS_INVALID_FILTER' });
            const id = nextId();
            activate(id, f.data as SubscriptionFilter);
            return send({ type: 'subscribed', id, filter: f.data });
          }
          if (msg.subscriptionId) {
            const row = ctx.db.prepare('SELECT filter_json FROM subscriptions WHERE id = ? AND owner_id = ?').get(msg.subscriptionId, userId) as
              | { filter_json: string }
              | undefined;
            if (!row) return send({ type: 'error', message: '订阅不存在', code: 'WS_SUBSCRIPTION_NOT_FOUND' });
            const id = nextId();
            activate(id, JSON.parse(row.filter_json) as SubscriptionFilter);
            return send({ type: 'subscribed', id, subscriptionId: msg.subscriptionId, filter: JSON.parse(row.filter_json) });
          }
          return send({ type: 'error', message: 'subscribe 需要 filter 或 subscriptionId', code: 'WS_SUBSCRIBE_TARGET_REQUIRED' });
        }
        case 'unsubscribe': {
          ctx.bus.unsubscribe(msg.id);
          active.delete(msg.id);
          return send({ type: 'unsubscribed', id: msg.id });
        }
        case 'clear': {
          for (const id of active.keys()) ctx.bus.unsubscribe(id);
          active.clear();
          return send({ type: 'cleared' });
        }
        default:
          return send({ type: 'error', message: '未知 action', code: 'WS_UNKNOWN_ACTION' });
      }
    }

    socket.on('message', (raw) => {
      // 防御：非对象帧（如 "null"）或任意异常都不得使进程崩溃
      let parsed: unknown;
      try {
        parsed = JSON.parse(String(raw));
      } catch {
        return send({ type: 'error', message: '无效 JSON', code: 'WS_INVALID_JSON' });
      }
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        return send({ type: 'error', message: '消息必须是 JSON 对象', code: 'WS_NOT_OBJECT' });
      }
      try {
        dispatch(parsed as ClientMessage);
      } catch (err) {
        send({ type: 'error', message: '处理失败：' + (err instanceof Error ? err.message : String(err)), code: 'WS_HANDLER_ERROR' });
      }
    });

    socket.on('close', () => {
      ctx.sockets.delete(socket);
      for (const id of active.keys()) ctx.bus.unsubscribe(id);
      active.clear();
    });
  });
}

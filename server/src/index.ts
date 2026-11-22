import Fastify from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import fastifyStatic from '@fastify/static';
import fs from 'node:fs';
import type { WebSocket } from 'ws';
import { config } from './config.js';
import { db } from './db/database.js';
import { EventBus } from './bus/eventBus.js';
import { ReplayEngine } from './replay/replayEngine.js';
import { registerRoutes } from './api/routes.js';
import { registerWs } from './api/ws.js';

const app = Fastify({ logger: true });
await app.register(cors, { origin: true });
await app.register(websocket);

// 单进程部署：若前端已构建（web/dist 存在），由后端直接托管静态资源与 SPA 入口
if (fs.existsSync(config.webDist)) {
  await app.register(fastifyStatic, { root: config.webDist });
  app.setNotFoundHandler((req, reply) => {
    if (req.raw.url?.startsWith('/api') || req.raw.url?.startsWith('/ws')) {
      return reply.code(404).send({ error: 'Not found' });
    }
    return reply.sendFile('index.html');
  });
  app.log.info(`静态托管前端构建产物：${config.webDist}`);
}

if (!process.env.JWT_SECRET) {
  app.log.warn('JWT_SECRET 未设置，正在使用开发默认密钥——仅用于本地演示，部署前必须注入环境变量。');
}

const bus = new EventBus();
const replay = new ReplayEngine(bus, db);
const sockets = new Set<WebSocket>();

const ctx = {
  db,
  bus,
  replay,
  sockets,
  broadcast: (msg: Record<string, unknown>) => {
    const payload = JSON.stringify(msg);
    for (const s of sockets) {
      if (s.readyState === s.OPEN) s.send(payload);
    }
  },
};

registerRoutes(app, ctx);
registerWs(app, ctx);

try {
  await app.listen({ port: config.port, host: config.host });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}

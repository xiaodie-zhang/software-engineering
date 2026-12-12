# F1 实时数据平台

基于 [OpenF1](https://openf1.org) 的 F1 赛车实时数据平台原型，实现 **采集 → 持久化 → 订阅 → 实时分发 → 历史查询/回放** 的完整链路，同时服务两类异构消费者：赛车爱好者（GUI）与第三方开发者（API）。

## 核心能力

- **数据采集**：从 OpenF1 拉取遥测（Speed/Throttle/Brake/Gear/RPM）、赛道位置、圈速与分段、排名、进站、天气、赛事控制事件（红旗/安全车），归一化后全部持久化。
- **按需订阅**：GUI 用户与 API 开发者各自创建订阅规则（按数据类型 / 比赛 / 车手），服务端按订阅过滤，只推送命中的数据子集（R7 的核心）。
- **实时分发**：WebSocket + 进程内 pub/sub 总线，回放引擎把历史比赛按时间节奏重放成"正在进行的比赛"。
- **历史查询与回放**：圈速对比、单圈遥测分析、天气时间线、赛事事件。
- **开发者 API**：REST + WebSocket，API Key 鉴权（SHA-256 哈希存储）。
- **账户与角色**：普通用户（GUI）与开发者（API Key）两种角色、不同权限；支持个人资料管理、修改密码、注销账号（级联删除订阅与 Key）。

## 目录结构

```
server/   Node.js + TypeScript（Fastify）后端
web/      React + Vite + Recharts 前端
docs/     architecture.md（架构文档）、demo-script.md（答辩演示脚本）
```

## 快速开始

要求 Node.js ≥ 22（使用内置 `node:sqlite`，无需外部数据库）。

### 方式一：单进程部署（推荐，答辩/演示用）

```bash
npm install
npm run seed -- --year 2024 --country Monaco --type Race --drivers 6   # 回填数据（已回填可跳过）
npm run deploy        # = build 前端 + 启动后端，后端同时托管页面与 API
```

打开 **http://localhost:4000**：游客可直接浏览历史数据（圈速、遥测、赛道图、天气、事件）；注册登录后可观看实时回放、创建订阅、使用开发者 API。一个进程、一个地址，前端页面与 `/api`、`/ws` 都由后端提供。

### 方式二：前后端分离开发（热更新）

```bash
npm install
npm run dev:server     # 后端 :4000
npm run dev:web        # 前端 :5173（已代理 /api 与 /ws 到后端）
```

打开 http://localhost:5173 。

## 常用命令

| 命令 | 说明 |
|---|---|
| `npm test` | 后端单元测试（Vitest） |
| `npm run seed -- ...` | 从 OpenF1 回填数据 |
| `npm run replay` | 命令行回放（可选，演示用） |
| `npm run dev:server` / `dev:web` | 启动后端 / 前端 |

> 回填数据缓存在 `server/data/cache/`，重复回填同一 session 会命中缓存，不会重复请求 OpenF1。

## 技术栈

- **后端**：Node.js + TypeScript + Fastify + WebSocket + `node:sqlite`（内置，零外部数据库依赖）
- **前端**：React + Vite + Recharts
- **认证**：JWT（GUI）+ API Key（第三方，SHA-256 哈希）
- **实时**：WebSocket + 进程内 pub/sub 总线（可换 Redis/NATS，见架构文档）

详细设计见 [docs/architecture.md](docs/architecture.md)，答辩演示步骤见 [docs/demo-script.md](docs/demo-script.md)。

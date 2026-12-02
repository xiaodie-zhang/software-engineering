# 历史页单圈赛道图 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在「历史查询」页为选中的车手与圈号绘制 SVG 赛道走线，并标出起点/终点。

**Architecture:** 服务端新增按圈取 location 点的查询与 REST 接口（圈边界复用单圈遥测的规则）；前端新增一个纯函数把 x/y 归一化为 SVG 坐标（等比例、y 轴翻转），再由一个 SVG 组件绘制，接入历史页现有的车手/圈号选择器。不引入任何新依赖。

**Tech Stack:** Node.js 22 + Fastify + `node:sqlite`（服务端）；React 19 + TypeScript + Vite（前端）；Vitest 5（两端测试）。

**Spec:** [docs/superpowers/specs/2026-12-02-history-lap-track-map-design.md](../specs/2026-12-02-history-lap-track-map-design.md)

## Global Constraints

- 不新增依赖；不接入 Leaflet / 高德 / Google 或任何地图瓦片。
- 前端用 SVG，不用 canvas；服务端只提供按车手 + 圈号的位置点，不提供整场 session 的位置查询。
- 服务端 import 使用 `.js` 后缀（NodeNext）；前端 import 不带后缀。
- UI 文案使用中文。
- 不修改 `location` 表结构或回放引擎。
- Node.js ≥ 22。

## Review Focus

1. **该圈没有任何位置点**：历史页显示「该圈没有位置数据」，不崩溃、不出现空 SVG。
2. **点少于两个或全部重合**：`trackGeometry` 返回 `null`，不产生 `NaN`/`Infinity` 坐标。
3. **最后一圈的边界**：没有下一圈时用 `start + 3 分钟` 兜底，不能把后面的点串进这一圈。
4. **车手/session 过滤**：只返回所选 session、所选车手的点，不能混入其他车手或场次。
5. **等比例与方向**：赛道不变形；笛卡尔 y 轴在 SVG 中翻转，赛道不上下镜像。

---

### Task 1: 服务端按圈查询位置点 + REST 接口

**Files:**
- Modify: `server/src/db/queries.ts`（在 `getLapTelemetry` 之后新增）
- Modify: `server/src/api/routes.ts`（在 telemetry 路由之后新增）
- Create: `server/src/db/queries.test.ts`

**Interfaces:**
- Produces:
  - `getLapLocation(db: DatabaseSync, sessionKey: number, driverNumber: number, lapNumber: number): Row[]`
  - `GET /api/sessions/:key/location?driver_number=<n>&lap_number=<n>` → `{ location: { ts: number; x: number; y: number; z: number }[] }`
- Consumes: 现有的 `all()` 私有查询助手；`laps` / `location` 表。

- [ ] **Step 1: 写失败测试**

创建 `server/src/db/queries.test.ts`：

```ts
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { getLapLocation } from './queries.js';

let db: DatabaseSync;

function insertLap(sessionKey: number, driverNumber: number, lapNumber: number, ts: number): void {
  db.prepare(
    'INSERT INTO laps (session_key, driver_number, lap_number, ts) VALUES (?, ?, ?, ?)',
  ).run(sessionKey, driverNumber, lapNumber, ts);
}

function insertPoint(sessionKey: number, driverNumber: number, ts: number): void {
  db.prepare(
    'INSERT INTO location (session_key, driver_number, ts, x, y, z) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(sessionKey, driverNumber, ts, ts, ts * 2, 0);
}

beforeEach(() => {
  db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE laps (
      session_key INTEGER NOT NULL, driver_number INTEGER NOT NULL,
      lap_number INTEGER NOT NULL, ts INTEGER NOT NULL,
      lap_duration REAL, sector1 REAL, sector2 REAL, sector3 REAL,
      PRIMARY KEY (session_key, driver_number, lap_number)
    );
    CREATE TABLE location (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_key INTEGER NOT NULL, driver_number INTEGER NOT NULL,
      ts INTEGER NOT NULL, x REAL, y REAL, z REAL
    );
  `);
  insertLap(9523, 1, 1, 1000);
  insertLap(9523, 1, 2, 2000);
  for (const ts of [900, 1000, 1500, 1999, 2000, 181999, 182000]) insertPoint(9523, 1, ts);
  insertPoint(9523, 2, 1000);
  insertPoint(9999, 1, 1000);
});

describe('getLapLocation', () => {
  it('只返回所选 session、车手、圈时间窗内的点', () => {
    const rows = getLapLocation(db, 9523, 1, 1);
    expect(rows.map((r) => r.ts)).toEqual([1000, 1500, 1999]);
  });

  it('最后一圈用 start + 3 分钟兜底', () => {
    const rows = getLapLocation(db, 9523, 1, 2);
    expect(rows.map((r) => r.ts)).toEqual([2000, 181999]);
  });

  it('不存在的圈返回空数组', () => {
    expect(getLapLocation(db, 9523, 1, 99)).toEqual([]);
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npm run test -w server -- queries.test.ts`
Expected: FAIL，`getLapLocation is not a function` 或导入失败。

- [ ] **Step 3: 实现 `getLapLocation`**

在 `server/src/db/queries.ts` 的 `getLapTelemetry` 之后加入：

```ts
export function getLapLocation(
  db: DatabaseSync,
  sessionKey: number,
  driverNumber: number,
  lapNumber: number,
): Row[] {
  const laps = all(
    db,
    `SELECT ts FROM laps WHERE session_key = ? AND driver_number = ? ORDER BY lap_number`,
    sessionKey,
    driverNumber,
  );
  const lap = laps[lapNumber - 1];
  if (!lap) return [];
  const next = laps[lapNumber];
  const start = lap.ts as number;
  const end = next ? (next.ts as number) : start + 3 * 60_000;
  return all(
    db,
    `SELECT ts, x, y, z FROM location WHERE session_key = ? AND driver_number = ? AND ts >= ? AND ts < ? ORDER BY ts`,
    sessionKey,
    driverNumber,
    start,
    end,
  );
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npm run test -w server -- queries.test.ts`
Expected: PASS，3 个测试通过。

- [ ] **Step 5: 新增 REST 路由**

在 `server/src/api/routes.ts` 的 telemetry 路由之后加入：

```ts
app.get('/api/sessions/:key/location', (req, reply) => {
  if (!auth(req)) return reply.code(401).send({ error: '未认证' });
  const key = Number((req.params as { key: string }).key);
  const { driver_number, lap_number } = req.query as { driver_number?: string; lap_number?: string };
  const dn = Number(driver_number);
  const ln = Number(lap_number);
  if (!driver_number || !lap_number || Number.isNaN(dn) || Number.isNaN(ln)) {
    return reply.code(400).send({ error: '需要 driver_number 和 lap_number' });
  }
  return { location: q.getLapLocation(db, key, dn, ln) };
});
```

- [ ] **Step 6: 类型检查并跑服务端全量测试**

Run: `npm run build -w server && npm test`
Expected: `tsc` 成功；server 现有 27 + 新增 3 = 30 个测试全部通过。

- [ ] **Step 7: 提交**

```bash
git add server/src/db/queries.ts server/src/db/queries.test.ts server/src/api/routes.ts
git commit -m "feat(server): add lap location query and endpoint

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 2: 前端坐标归一化纯函数 + 单测

**Files:**
- Create: `web/src/trackMap.ts`
- Create: `web/src/trackMap.test.ts`

**Interfaces:**
- Produces:
  - `interface TrackPoint { x: number; y: number }`
  - `interface TrackGeometry { polyline: string; start: { x: number; y: number } }`
  - `trackGeometry(points: TrackPoint[], width: number, height: number, padding: number): TrackGeometry | null`
- Consumes: 无。

- [ ] **Step 1: 写失败测试**

创建 `web/src/trackMap.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { trackGeometry } from './trackMap';

describe('trackGeometry', () => {
  it('少于两个点返回 null', () => {
    expect(trackGeometry([], 800, 400, 24)).toBeNull();
    expect(trackGeometry([{ x: 0, y: 0 }], 800, 400, 24)).toBeNull();
  });

  it('所有点重合时返回 null', () => {
    expect(trackGeometry([{ x: 5, y: 5 }, { x: 5, y: 5 }], 800, 400, 24)).toBeNull();
  });

  it('等比例缩放并居中', () => {
    const geo = trackGeometry(
      [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
        { x: 0, y: 100 },
      ],
      800,
      400,
      24,
    );
    expect(geo).not.toBeNull();
    expect(geo!.polyline).toBe('224,376 576,376 576,24 224,24');
    expect(geo!.start).toEqual({ x: 224, y: 376 });
  });

  it('翻转 y 轴：原始 y 越大越靠上', () => {
    const geo = trackGeometry([{ x: 0, y: 0 }, { x: 0, y: 100 }], 800, 400, 24);
    expect(geo!.polyline).toBe('400,376 400,24');
  });
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `npm run test:web`
Expected: FAIL，`Failed to resolve import "./trackMap"`。

- [ ] **Step 3: 实现 `trackGeometry`**

创建 `web/src/trackMap.ts`：

```ts
export interface TrackPoint {
  x: number;
  y: number;
}

export interface TrackGeometry {
  polyline: string;
  start: { x: number; y: number };
}

export function trackGeometry(
  points: TrackPoint[],
  width: number,
  height: number,
  padding: number,
): TrackGeometry | null {
  if (points.length < 2) return null;

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const dx = maxX - minX;
  const dy = maxY - minY;
  if (dx === 0 && dy === 0) return null;

  const availableW = width - padding * 2;
  const availableH = height - padding * 2;
  const scale = Math.min(dx > 0 ? availableW / dx : Infinity, dy > 0 ? availableH / dy : Infinity);
  const drawW = dx * scale;
  const drawH = dy * scale;
  const offsetX = padding + (availableW - drawW) / 2;
  const offsetY = padding + (availableH - drawH) / 2;

  const round = (n: number) => Math.round(n * 100) / 100;
  const map = (p: TrackPoint) => ({
    x: round(offsetX + (p.x - minX) * scale),
    y: round(offsetY + (maxY - p.y) * scale),
  });

  const mapped = points.map(map);
  return {
    polyline: mapped.map((p) => `${p.x},${p.y}`).join(' '),
    start: mapped[0],
  };
}
```

- [ ] **Step 4: 运行测试确认通过**

Run: `npm run test:web`
Expected: PASS，14 + 4 = 18 个测试通过。

- [ ] **Step 5: 提交**

```bash
git add web/src/trackMap.ts web/src/trackMap.test.ts
git commit -m "test(web): add track geometry helper with unit tests

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 3: SVG 组件并接入历史页

**Files:**
- Create: `web/src/components/LapTrackMap.tsx`
- Modify: `web/src/views/History.tsx`

**Interfaces:**
- Consumes:
  - `trackGeometry`、`TrackPoint` from `web/src/trackMap.ts`（Task 2）
  - `GET /api/sessions/:key/location?driver_number=&lap_number=` → `{ location: { x: number; y: number }[] }`（Task 1）
- Produces: `LapTrackMap({ points: TrackPoint[], title: string })` 组件。

- [ ] **Step 1: 创建 `LapTrackMap`**

创建 `web/src/components/LapTrackMap.tsx`：

```tsx
import { trackGeometry, type TrackPoint } from '../trackMap';

export function LapTrackMap({ points, title }: { points: TrackPoint[]; title: string }) {
  const geo = trackGeometry(points, 800, 400, 24);

  return (
    <div className="panel">
      <div className="panel-head">{title}</div>
      <div className="panel-body">
        {geo == null ? (
          <span className="hint-note">该圈没有位置数据</span>
        ) : (
          <svg
            viewBox="0 0 800 400"
            preserveAspectRatio="xMidYMid meet"
            style={{ width: '100%', height: 320, display: 'block' }}
            role="img"
            aria-label={title}
          >
            <polyline
              points={geo.polyline}
              fill="none"
              stroke="#3987e5"
              strokeWidth={3}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <circle cx={geo.start.x} cy={geo.start.y} r={6} fill="#00c853" />
            <text x={geo.start.x + 10} y={geo.start.y - 10} fill="#9aa1ac" fontSize={12}>
              起/终
            </text>
          </svg>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: 在历史页拉取位置点**

在 `History.tsx` 顶部加入：

```ts
import { LapTrackMap } from '../components/LapTrackMap';
import type { TrackPoint } from '../trackMap';
```

在状态区加入：

```ts
const [track, setTrack] = useState<TrackPoint[]>([]);
```

在现有的单圈遥测 effect 之后加入：

```ts
useEffect(() => {
  if (!sessionKey || !lapDriver) return;
  api<{ location: { x: number; y: number }[] }>(
    `/sessions/${sessionKey}/location?driver_number=${lapDriver}&lap_number=${lapNumber}`,
  )
    .then((r) => setTrack(r.location.map((p) => ({ x: p.x, y: p.y }))))
    .catch(() => setTrack([]));
}, [sessionKey, lapDriver, lapNumber]);
```

- [ ] **Step 3: 插入全宽赛道图面板**

在「单圈遥测 / 天气」两列网格之后、「赛事事件」面板之前加入：

```tsx
<div style={{ marginBottom: 16 }}>
  <LapTrackMap
    points={track}
    title={`单圈赛道图${lapDriver != null ? ` · ${driverName(lapDriver)}` : ''} 第 ${lapNumber} 圈`}
  />
</div>
```

- [ ] **Step 4: 构建并手动验证**

Run: `npm run build`，重启服务后打开 http://localhost:4000 → 历史查询 → Monaco → 车手 #1、第 1 圈。

Expected:
- 出现「单圈赛道图 · VER 第 1 圈」面板，赛道是闭合走线，起点有绿色圆点与「起/终」；
- 切换车手/圈号时图随之变化；
- 切到一个没有位置数据的圈（若有）显示「该圈没有位置数据」；
- 浏览器控制台无报错。

- [ ] **Step 5: 提交**

```bash
git add web/src/components/LapTrackMap.tsx web/src/views/History.tsx
git commit -m "feat(web): show per-lap track map in history

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 4: 全量验证

**Files:**
- 无新增；只运行验证命令。

**Interfaces:**
- Consumes: Task 1-3 的全部改动。

- [ ] **Step 1: 跑全部测试**

Run: `npm test && npm run test:web`
Expected: server 30 个测试通过；web 18 个测试通过。

- [ ] **Step 2: 构建**

Run: `npm run build`
Expected: `tsc --noEmit` 与 `vite build` 成功。

- [ ] **Step 3: 接口冒烟**

用登录 token 调用：

```bash
curl -H "Authorization: Bearer <token>" \
  "http://localhost:4000/api/sessions/9523/location?driver_number=1&lap_number=1" | head -c 300
```

Expected: 返回 `{"location":[{"ts":...,"x":...,"y":...,"z":...}, ...]}`，点数与 `location` 表中该圈的数量一致；缺少参数时返回 400。

- [ ] **Step 4: 页面冒烟**

打开历史查询，确认地图走线、起点标记、切换圈号后更新，均正常。

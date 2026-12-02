# 实时看板订阅选择器 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让实时看板的订阅面板只展示并激活用户在「订阅管理」中已创建的订阅，彻底移除页面上的临时规则编辑与自动订阅。

**Architecture:** 纯前端改动。新增一个无 React 依赖的纯函数模块承载订阅描述、兼容性判断与图表车手推导，并为其补 Vitest 单测；`Live.tsx` 改为拉取 `/api/subscriptions`、通过已有的 `subscribeById` 激活，并按激活订阅过滤遥测数据。服务端协议不变。

**Tech Stack:** React 19 + TypeScript + Vite 8；Vitest 5（workspace 已由 server 提升到根 `node_modules`）。

**Spec:** [docs/superpowers/specs/2026-12-02-live-subscription-picker-design.md](../specs/2026-12-02-live-subscription-picker-design.md)

## Global Constraints

- 不修改服务端代码；按 ID 订阅协议 `{ action: 'subscribe', subscriptionId }` 与 `subscribed` 回执中的 `subscriptionId` 已存在。
- 不引入新的 UI 设计体系；复用 `.panel`、`.table.data`、`.btn`、`.chip`、`.hint-note`、`.muted`。
- UI 文案使用中文，与现有页面一致。
- 订阅的创建/编辑/删除仍只在「订阅管理」页进行。
- 激活状态属于当前 WS 连接，不做刷新恢复。
- Node.js ≥ 22。

## Review Focus

1. **没有任何订阅**：实时页订阅面板显示空状态与去「订阅管理」的引导，不报错、不空白。
2. **订阅限定 session 与当前回放不一致**：该行置灰、按钮禁用、显示原因，点击不发任何 WS 消息。
3. **快速重复点击激活/停用**：pending 期间按钮禁用，不产生重复的 WS 订阅。
4. **激活的订阅在另一个标签页被删除或改名**：实时页不崩溃，名称回退到规则描述。
5. **多条遥测事件来自不同车手**：图表只显示首个限定车手的遥测订阅对应的数据，不混线。

---

### Task 1: 订阅纯函数模块与单测

**Files:**
- Create: `web/src/liveSubscriptions.ts`
- Create: `web/src/liveSubscriptions.test.ts`
- Create: `web/vitest.config.ts`
- Modify: `web/package.json`
- Modify: `package.json`
- Modify: `web/src/views/Subscriptions.tsx:6-13`（改为复用共享 `describeFilter`）

**Interfaces:**
- Produces:
  - `describeFilter(filter: SubscriptionFilter): string`
  - `isFilterCompatible(filter: SubscriptionFilter, sessionKey: number | null): boolean`
  - `deriveDisplayDriver(filters: SubscriptionFilter[]): number | null`
- Consumes: `SubscriptionFilter`、`EVENT_TYPE_LABEL` from `web/src/types.ts`

- [ ] **Step 1: 搭好 web 的测试运行器**

在 `web/package.json` 的 `scripts` 中加入：

```json
"test": "vitest run"
```

在 `devDependencies` 中加入（与 server 同版本）：

```json
"vitest": "^5.1.1"
```

在根 `package.json` 的 `scripts` 中加入：

```json
"test:web": "npm run test -w web"
```

创建 `web/vitest.config.ts`：

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
});
```

- [ ] **Step 2: 安装依赖并确认运行器可用**

Run: `npm install && npm run test:web -- --passWithNoTests`
Expected: 安装成功，Vitest 退出码 0（此时还没有测试文件）。

- [ ] **Step 3: 写失败测试**

创建 `web/src/liveSubscriptions.test.ts`：

```ts
import { describe, expect, it } from 'vitest';
import { deriveDisplayDriver, describeFilter, isFilterCompatible } from './liveSubscriptions';

describe('describeFilter', () => {
  it('列出事件类型与车手', () => {
    expect(describeFilter({ eventTypes: ['telemetry'], driverNumber: 44 })).toBe('遥测 · 车手 #44');
  });

  it('空事件类型显示全部类型', () => {
    expect(describeFilter({ eventTypes: [] })).toBe('全部类型');
  });

  it('带 session 时按顺序拼接', () => {
    expect(describeFilter({ eventTypes: ['weather', 'race_control'], sessionKey: 9999 })).toBe(
      '天气、赛事事件 · session 9999',
    );
  });
});

describe('isFilterCompatible', () => {
  it('不限定 session 的订阅总是兼容', () => {
    expect(isFilterCompatible({ eventTypes: ['telemetry'] }, 5)).toBe(true);
  });

  it('限定当前 session 时兼容', () => {
    expect(isFilterCompatible({ eventTypes: ['telemetry'], sessionKey: 5 }, 5)).toBe(true);
  });

  it('限定其它 session 时不兼容', () => {
    expect(isFilterCompatible({ eventTypes: ['telemetry'], sessionKey: 6 }, 5)).toBe(false);
  });

  it('当前没有选中 session 时，限定 session 的订阅不兼容', () => {
    expect(isFilterCompatible({ eventTypes: ['telemetry'], sessionKey: 5 }, null)).toBe(false);
  });
});

describe('deriveDisplayDriver', () => {
  it('返回首个限定车手的遥测订阅车手', () => {
    expect(
      deriveDisplayDriver([
        { eventTypes: ['weather'], driverNumber: 1 },
        { eventTypes: ['telemetry'], driverNumber: 44 },
      ]),
    ).toBe(44);
  });

  it('没有限定车手的遥测订阅时返回 null', () => {
    expect(deriveDisplayDriver([{ eventTypes: ['telemetry'] }])).toBeNull();
  });

  it('多个车手的遥测订阅时取第一个', () => {
    expect(
      deriveDisplayDriver([
        { eventTypes: ['telemetry'], driverNumber: 1 },
        { eventTypes: ['telemetry'], driverNumber: 44 },
      ]),
    ).toBe(1);
  });
});
```

- [ ] **Step 4: 运行测试确认失败**

Run: `npm run test:web`
Expected: FAIL，报错类似 `Failed to resolve import "./liveSubscriptions"`。

- [ ] **Step 5: 实现纯函数模块**

创建 `web/src/liveSubscriptions.ts`：

```ts
import type { SubscriptionFilter } from './types';
import { EVENT_TYPE_LABEL } from './types';

export function describeFilter(filter: SubscriptionFilter): string {
  const types = filter.eventTypes.length > 0
    ? filter.eventTypes.map((t) => EVENT_TYPE_LABEL[t]).join('、')
    : '全部类型';
  const parts = [types];
  if (filter.driverNumber != null) parts.push(`车手 #${filter.driverNumber}`);
  if (filter.sessionKey != null) parts.push(`session ${filter.sessionKey}`);
  return parts.join(' · ');
}

export function isFilterCompatible(filter: SubscriptionFilter, sessionKey: number | null): boolean {
  return filter.sessionKey == null || filter.sessionKey === sessionKey;
}

export function deriveDisplayDriver(filters: SubscriptionFilter[]): number | null {
  for (const filter of filters) {
    if (filter.eventTypes.includes('telemetry') && filter.driverNumber != null) {
      return filter.driverNumber;
    }
  }
  return null;
}
```

- [ ] **Step 6: 运行测试确认通过**

Run: `npm run test:web`
Expected: PASS，10 个测试全部通过。

- [ ] **Step 7: 让订阅管理页复用共享函数**

在 `web/src/views/Subscriptions.tsx` 中删除本地 `describeFilter` 定义（第 6-13 行），改为：

```ts
import { describeFilter } from '../liveSubscriptions';
```

- [ ] **Step 8: 类型检查与构建**

Run: `npm run build -w web`
Expected: `tsc --noEmit` 与 `vite build` 均成功。

- [ ] **Step 9: 提交**

```bash
git add web/src/liveSubscriptions.ts web/src/liveSubscriptions.test.ts web/vitest.config.ts web/package.json package.json package-lock.json web/src/views/Subscriptions.tsx
git commit -m "test(web): add shared subscription helpers with unit tests

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 2: 实时看板改为选择已创建订阅

**Files:**
- Modify: `web/src/views/Live.tsx`
- Test: 手动验证（说明见 Step 5）

**Interfaces:**
- Consumes:
  - `describeFilter`、`isFilterCompatible`、`deriveDisplayDriver` from `web/src/liveSubscriptions.ts`（Task 1）
  - `LiveClient.subscribeById(subscriptionId: string): void`、`LiveClient.unsubscribe(id: string): void` from `web/src/ws.ts`
  - `api<{ subscriptions: Subscription[] }>('/subscriptions')`
- Produces: 无（页面组件）

- [ ] **Step 1: 新增订阅列表与激活状态**

在 `Live.tsx` 顶部把类型导入改为只保留仍在使用的：

```ts
import type { RaceEvent, Session, Subscription, SubscriptionFilter } from '../types';
import { deriveDisplayDriver, describeFilter, isFilterCompatible } from '../liveSubscriptions';
```

删除原来的 `EventType`、`Driver` 类型导入和 `ALL_EVENT_TYPES`、`EVENT_TYPE_LABEL` 导入（面板不再使用）。

把 `ActiveSub` 改为：

```ts
interface ActiveSub {
  wsId: string;
  subscriptionId: string;
  label?: string | null;
  filter: SubscriptionFilter;
}
```

`TPoint` 增加 `driverNumber: number | null` 字段。

- [ ] **Step 2: 增加页面状态与数据加载**

- 新增：`const [subs, setSubs] = useState<Subscription[]>([]);`
- 新增：`const [pendingIds, setPendingIds] = useState<string[]>([]);`
- 删除：`drivers`、`selectedDriver`、`subTypes`、`subDriver`、`autoSubKeyRef`。
- 新增三个 ref：两个最新值 ref 供 `handleMessage` 读取当前状态，一个同步的 pending 集合用于防连点：

```ts
const subsRef = useRef<Subscription[]>([]);
const activeSubsRef = useRef<ActiveSub[]>([]);
const pendingRef = useRef<Set<string>>(new Set());
useEffect(() => { subsRef.current = subs; }, [subs]);
useEffect(() => { activeSubsRef.current = activeSubs; }, [activeSubs]);
```

- 在拉取 sessions 的 effect 旁新增订阅加载：

```ts
useEffect(() => {
  api<{ subscriptions: Subscription[] }>('/subscriptions')
    .then((r) => setSubs(r.subscriptions))
    .catch((e) => setError(e.message));
}, []);
```

- 删除拉取 `/sessions/:key` 获取车手的 effect。

- [ ] **Step 3: 改写 WS 消息处理**

`subscribed` 分支只处理带 `subscriptionId` 的回执：

```ts
case 'subscribed': {
  const wsId = m.id as string;
  const subscriptionId = m.subscriptionId as string | undefined;
  if (!subscriptionId) break;
  const filter = (m.filter ?? { eventTypes: [] }) as SubscriptionFilter;
  const label = subsRef.current.find((s) => s.id === subscriptionId)?.label ?? null;
  setActiveSubs((prev) =>
    prev.some((s) => s.wsId === wsId) ? prev : [...prev, { wsId, subscriptionId, label, filter }],
  );
  pendingRef.current.delete(subscriptionId);
  setPendingIds((prev) => prev.filter((id) => id !== subscriptionId));
  break;
}
```

`unsubscribed` 分支按 wsId 移除并清理 pending：

```ts
case 'unsubscribed': {
  const wsId = m.id as string;
  const sub = activeSubsRef.current.find((s) => s.wsId === wsId);
  setActiveSubs((prev) => prev.filter((s) => s.wsId !== wsId));
  if (sub) {
    pendingRef.current.delete(sub.subscriptionId);
    setPendingIds((prev) => prev.filter((id) => id !== sub.subscriptionId));
  }
  break;
}
```

`cleared` 分支同时 `pendingRef.current.clear()` 与 `setPendingIds([])`；新增 `error` 分支：`setError(m.message as string); pendingRef.current.clear(); setPendingIds([]);`。

- [ ] **Step 4: 改写激活/停用与遥测缓冲**

新增两个函数：

```ts
function deactivate(wsId: string): void {
  const target = activeSubsRef.current.find((s) => s.wsId === wsId);
  if (!target || pendingRef.current.has(target.subscriptionId)) return;
  pendingRef.current.add(target.subscriptionId);
  setPendingIds((prev) => [...prev, target.subscriptionId]);
  clientRef.current?.unsubscribe(wsId);
}

function toggleSubscription(sub: Subscription): void {
  if (!selectedSession || pendingRef.current.has(sub.id)) return;
  if (!isFilterCompatible(sub.filter, selectedSession)) return;
  const active = activeSubs.find((s) => s.subscriptionId === sub.id);
  if (active) {
    deactivate(active.wsId);
    return;
  }
  pendingRef.current.add(sub.id);
  setPendingIds((prev) => [...prev, sub.id]);
  clientRef.current?.subscribeById(sub.id);
}
```

- 删除 `autoSubscribe()` 及其 `useEffect`。
- 遥测事件写入缓冲时带上车手：`driverNumber: ev.driverNumber`。
- 渲染前计算显示车手与视图数据：

```ts
const displayDriver = deriveDisplayDriver(activeSubs.map((s) => s.filter));
const data = [...bufRef.current];
const viewData = displayDriver == null ? data : data.filter((p) => p.driverNumber === displayDriver);
const latest = viewData[viewData.length - 1];
```

两个 `LineChart` 的 `data` 由 `data` 改为 `viewData`，所有读数使用 `latest`。

- 切换 session 的 `onChange` 改为：

```ts
onChange={(e) => {
  setSelectedSession(Number(e.target.value));
  clientRef.current?.clear();
  bufRef.current = [];
  seqRef.current = 0;
  setPositions(new Map());
  setFeed([]);
  setWeather(null);
  pendingRef.current.clear();
  setPendingIds([]);
}}
```

- [ ] **Step 5: 重写订阅面板 JSX**

用「我的订阅」表格替换类型 chip 行、车手选择与「添加订阅」按钮。表格复用 `.data`：

```tsx
{subs.length === 0 ? (
  <div className="hint-note">还没有订阅规则，先去「订阅管理」创建一条，再回来激活。</div>
) : (
  <table className="data">
    <thead><tr><th>操作</th><th>名称</th><th>规则</th></tr></thead>
    <tbody>
      {subs.map((s) => {
        const compatible = isFilterCompatible(s.filter, selectedSession);
        const active = activeSubs.some((a) => a.subscriptionId === s.id);
        const pending = pendingIds.includes(s.id);
        return (
          <tr key={s.id} style={compatible ? undefined : { opacity: 0.45 }}>
            <td>
              <button
                className="btn sm"
                disabled={!compatible || !selectedSession || pending}
                onClick={() => toggleSubscription(s)}
              >
                {active ? '停用' : '激活'}
              </button>
            </td>
            <td>{s.label || <span className="muted">未命名</span>}</td>
            <td className="muted">
              {describeFilter(s.filter)}
              {!compatible && (
                <div className="hint-note">限定 session {s.filter.sessionKey}，与当前回放不符</div>
              )}
            </td>
          </tr>
        );
      })}
    </tbody>
  </table>
)}
```

已激活 chip 区改为：

```tsx
{activeSubs.length === 0 ? (
  <span className="hint-note">还没有激活的订阅</span>
) : (
  activeSubs.map((a) => (
    <span key={a.wsId} className="chip on">
      {a.label || describeFilter(a.filter)}
      <button onClick={() => deactivate(a.wsId)}>×</button>
    </span>
  ))
)}
```

- [ ] **Step 6: 构建并手动验证**

Run: `npm run build`（构建 web 到 `web/dist`），然后重启服务 `npm run start`。

在 http://localhost:4000 手动检查：

1. 未激活任何订阅时开始回放：图表、读数、天气、事件流都保持空——证明自动订阅已移除。
2. 在「订阅管理」创建「遥测 · 车手 #1（当前 session）」与「天气+赛事事件（不限定 session）」，回到实时页：两条都列出。
3. 激活「天气+赛事事件」：天气面板与事件流开始更新；激活「遥测 · #1」：速度/油门/刹车曲线与读数开始滚动。
4. 停用「天气+赛事事件」：不再出现新的天气/事件（面板保留最后一次值属正常）。
5. 快速连点「激活」：最多出现一个 chip，无重复订阅。
6. 若库中有多场 session，在「订阅管理」创建一条限定另一场 session 的订阅，刷新实时页：该行置灰、按钮禁用、显示「与当前回放不符」；只有一场时跳过此步（兼容性已有单测覆盖）。
7. 删除一条已激活的订阅后刷新实时页：页面正常渲染，不崩溃。

- [ ] **Step 7: 提交**

```bash
git add web/src/views/Live.tsx
git commit -m "feat(web): activate saved subscriptions from live dashboard

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 3: 同步答辩演示脚本

**Files:**
- Modify: `docs/demo-script.md:26-38`

**Interfaces:**
- Consumes: Task 2 的新交互（订阅管理中建订阅 → 实时页激活）
- Produces: 无

- [ ] **Step 1: 更新第 3 节（实时看板）**

把「默认已自动订阅…」改成先建订阅再激活的流程，至少覆盖：

```markdown
## 3. 实时看板 + 回放（G1、FR5）

- 先进入「订阅管理」，创建两条订阅：「第一个车手的遥测」（限定 Monaco Race + 车手 1）与「天气 + 赛事事件」（不限定比赛）。
- 进入「实时看板」，顶部选择 Monaco Race，倍速 60×；在订阅面板勾选激活这两条订阅，再点「开始回放」。
- 观察：速度曲线、油门/刹车曲线实时滚动，Speed/RPM/Gear 大数字跳动，天气面板更新，事件流出现进站/圈速/红旗消息。
- 讲：页面本身不抓数据，只激活你已保存的订阅；没有直播时，回放引擎把历史数据按时间节奏重放进总线，等价于"正在进行的比赛"。
```

- [ ] **Step 2: 更新第 4 节（按需订阅）**

把「改选数据类型 + 车手，点添加订阅」改成激活/停用已保存订阅，并保留隔离演示：

```markdown
## 4. 按需订阅（R6/R7、FR3/FR4）—— 核心演示

- 在实时页的订阅面板里激活/停用订阅，观察图表与事件流只随激活的订阅变化；点 chip 上的「×」取消激活。
- 重点演示**隔离**：开两个浏览器窗口（或用两个 API Key 各连 WS），窗口 A 只激活「车手 1 的遥测」，窗口 B 只激活「天气 + 赛事事件」，同时回放——
  - A 只收到车手 1 的遥测曲线，B 只收到天气/事件，两者流不相交。
  - 这就是"异构消费者按需订阅、只收自己订的数据、不推冗余全量流"的落地。
```

- [ ] **Step 3: 提交**

```bash
git add docs/demo-script.md
git commit -m "docs: update demo script for saved-subscription activation

Co-Authored-By: Claude Code <noreply@anthropic.com>"
```

---

### Task 4: 全量验证

**Files:**
- 无新增；只运行验证命令

**Interfaces:**
- Consumes: Task 1-3 的全部改动

- [ ] **Step 1: 跑全部测试**

Run: `npm test && npm run test:web`
Expected: server 现有测试全部通过；web 的 10 个测试通过。

- [ ] **Step 2: 构建**

Run: `npm run build`
Expected: `tsc --noEmit` 与 `vite build` 成功。

- [ ] **Step 3: 端到端冒烟**

Run: `npm run start`，打开 http://localhost:4000，按 Task 2 Step 6 的 1-7 再走一遍。
Expected: 全部符合预期；浏览器控制台无报错。

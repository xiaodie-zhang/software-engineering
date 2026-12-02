# 历史页单圈赛道图

日期：2026-12-02
状态：已确认（2026-12-02）

## 意图与原因

在「历史查询」页为选中的车手与圈号画一张赛道图：把 OpenF1 的 `location` x/y 点连成走线，并标出起终点。用户在历史分析时能直观看到这一圈的赛道形状与行驶轨迹。

OpenF1 的 x/y/z 是原点任意的笛卡尔坐标，不是经纬度，不能直接叠加到真实地理底图上（除非做赛道底图的坐标配准）。本方案不做地理底图，直接用坐标画赛道走线。

## 目标

- 服务端新增「按车手 + 圈号取位置点」的查询与 REST 接口，圈边界与现有单圈遥测一致。
- 历史页新增一张全宽「单圈赛道图」面板，复用现有的车手 / 圈号选择器，无需新增控件。
- 图用 SVG 绘制：赛道走线 + 起点/终点标记；空数据显示提示。
- 不新增依赖；纯前端 SVG，不需要 canvas 或地图库。

## 非目标

- 不做实时/回放中的动态赛道图。
- 不做多车手叠加对比、按速度着色、缩放/平移。
- 不接入 Leaflet / 高德 / Google 等地理地图或赛道底图配准。

## 方案

**选定：SVG + 纯函数归一化。** 历史页是静态图，只在切换车手/圈号时重绘；React 声明式渲染 `<polyline>`/`<circle>` 即可，代码最少、可测试，且和现有深色主题一致。

放弃的替代：
- Canvas：需要手写 `clearRect`/`beginPath`/`arc` 并自己管理重绘，只有高频动画才占优；这里是单圈静态数据。
- Recharts `ScatterChart`：坐标轴不保证等比例，赛道会被拉变形，不适合空间轨迹。

## 设计

### 服务端

- `server/src/db/queries.ts` 新增：
  ```ts
  export function getLapLocation(
    db: DatabaseSync,
    sessionKey: number,
    driverNumber: number,
    lapNumber: number,
  ): Row[]
  ```
  逻辑复制 `getLapTelemetry`：取该车手所有圈的 `ts`，第 `lapNumber` 圈的起点为 `laps[lapNumber-1].ts`，终点为下一圈的 `ts`（没有下一圈则 `start + 3 * 60_000`），查询
  `SELECT ts, x, y, z FROM location WHERE session_key = ? AND driver_number = ? AND ts >= ? AND ts < ? ORDER BY ts`。
- `server/src/api/routes.ts` 新增：
  `GET /api/sessions/:key/location?driver_number=&lap_number=`
  - 两者都必填，缺失返回 400；返回 `{ location: rows }`。
  - 需要登录（与其它历史接口一致）。
  - 不提供「整个 session 的位置」查询，避免一次返回数万点。

### 前端

- 新增 `web/src/trackMap.ts`：
  ```ts
  export interface TrackPoint { x: number; y: number }
  export interface TrackGeometry {
    polyline: string;        // "x1,y1 x2,y2 ..."
    start: { x: number; y: number };
  }
  export function trackGeometry(
    points: TrackPoint[],
    width: number,
    height: number,
    padding: number,
  ): TrackGeometry | null
  ```
  - 少于 2 个点返回 `null`。
  - 取 x/y 的 min/max，用 `scale = min((width-2p)/dx, (height-2p)/dy)` 保持等比例，并在可用区域内居中。
  - **翻转 y 轴**（笛卡尔 y 向上，SVG y 向下），避免赛道上下镜像。
  - `start` 取第一个点映射后的屏幕坐标。
- 新增 `web/src/components/LapTrackMap.tsx`：
  - props：`points: TrackPoint[]`、`title?: string`。
  - `viewBox="0 0 800 400"`、`preserveAspectRatio="xMidYMid meet"`、`width="100%"`。
  - `<polyline>` 画走线（描边 `#3987e5`，圆角连接）；起点画绿色圆点 + 「起/终」文字。
  - 少于 2 个点显示「该圈没有位置数据」。
- `web/src/views/History.tsx`：
  - 新增 `track` 状态；在现有的 `sessionKey/lapDriver/lapNumber` effect 里并行拉取 `/sessions/:key/location?...`。
  - 在「单圈遥测 / 天气」两列之后、「赛事事件」之前，放一张全宽面板「单圈赛道图 · {车手} 第 {圈} 圈」。
  - 复用现有的 `lapDriver` / `lapNumber`，不新增选择器。

### 测试

- 服务端：`getLapLocation` 用内存 SQLite 建最小 `laps` / `location` 表，断言只返回指定车手、指定圈时间窗内的点，并验证最后一圈用 `+3 分钟`兜底。
- 前端：`trackGeometry` 单测覆盖：
  - 少于 2 点返回 null；
  - 等比例缩放（正方形轨迹映射后宽高相等）并居中；
  - y 轴翻转（原始 minY 映射到底部）；
  - polyline 点数与输入一致。

## 留给实现者

- 面板放在两列网格之后、事件面板之前；标题中的车手用 `name_acronym` 回退 `#编号`。
- 起点标记的具体样式与「起/终」文字偏移自行细化。
- 如果单圈点数特别多，可先原样绘制；实测 Monaco 一圈约几百到两千点，SVG 足够。

# 实时看板改为「选择已创建的订阅」

日期：2026-12-02
状态：已确认（2026-12-02）

## 意图与原因

实时看板目前有一个临时的订阅面板：现场勾数据类型、选车手，点「添加订阅」后直接向 WS 发 `subscribe(filter)`。这套规则不落库，和「订阅管理」页里创建并持久化的订阅重复，用户要输入两遍同样的参数。

改为：实时看板的订阅面板只列出当前账号在「订阅管理」中创建的订阅，用户勾选/取消即可激活/停用。数据流入完全由这些订阅决定，不再有页面自动订阅。

## 目标

- 实时看板展示当前用户的订阅规则列表，可多选激活。
- 激活时走已有的按 ID 订阅协议（`action: 'subscribe', subscriptionId`），由服务端校验归属并套用库里的过滤规则。
- 列表标明每条规则的名称与过滤内容。
- 订阅限定 session 且与当前回放 session 不一致时，展示为不可激活并给出原因（方案 B）。
- 无订阅时给出空状态，引导去「订阅管理」创建。
- 移除页面的临时规则编辑器与自动订阅（所选车手遥测 + 天气/赛事事件）。

## 非目标

- 不修改服务端 WS/API 协议（后端已支持 `subscriptionId`，`subscribed` 回执也已带 `subscriptionId`）。
- 不在实时页创建、编辑或删除订阅——这些仍只在「订阅管理」进行。
- 不实现跨页面/刷新后的激活状态恢复；激活状态仍属于当前 WS 连接。

## 方案

只有一种合理做法：**纯前端改动**。服务端已经支持 `subscribeById` 且校验 `owner_id`，前端 `LiveClient` 也已有 `subscribeById()`，其他方案（为激活单独加 REST 接口、或保留临时编辑器再回填参数）都会重复已有能力或达不到「只选已创建订阅」。

## 设计

### 数据流

1. 进入实时页：`GET /sessions` 与 `GET /subscriptions` 并行加载。
2. 订阅面板渲染 `subs`：
   - 标题：名称（未命名显示「未命名」）+ 规则描述（复用 `describeFilter` 的写法）。
   - 匹配判定：`filter.sessionKey == null || filter.sessionKey === selectedSession`。
   - 不匹配：置灰、不可点击，附「限定 session X，与当前回放不符」。
3. 点击一条可激活的订阅 → `client.subscribeById(sub.id)`，加入 pending 集合，按钮暂时禁用。
4. 收到 `subscribed`：用回执里的 `subscriptionId` 找到对应规则，记录 `{wsId: id, subscriptionId, ...}`。服务端对按 ID 订阅会回传 `subscriptionId`。
5. 取消激活：按 `subscriptionId` 找到 `wsId`，`unsubscribe(wsId)`。`unsubscribed` 回执里的 `id` 是 WS 侧 id。
6. `error` 回执显示在页面错误条，并清除对应 pending 状态。
7. 切换回放 session 时：`client.clear()` 清空激活订阅，并清空图表缓冲/排名/事件流/天气。

### 订阅面板状态

- `activeSubs` 扩展为 `{ wsId, subscriptionId, label, filter }`，用于渲染「已激活」状态与取消。
- `pendingIds: Set<string>` 防止重复点击产生重复 WS 订阅。

### 遥测图表与车手

旧页面有一个“所选车手”概念（用于自动订阅）。移除临时编辑器后：

- 每条 `telemetry` 事件带 `driverNumber`，写入缓冲时一并记录。
- 图表的显示车手 = 当前激活的、限定车手的遥测订阅中的第一个不同车手号；没有则显示全部（可能混合）。
- Speed/RPM/Gear 等读数来自筛选后的最后一条数据。
- 多条不同车手的遥测订阅同时激活时，图表跟随第一个激活的；不做分面展示（演示场景不需要）。

### 文档同步

`docs/demo-script.md` 第 3、4 节的演示流程改为：先在「订阅管理」创建订阅，再回实时看板勾选激活；说明数据只来自已激活订阅。

## 留给实现者

- 具体布局复用现有 `.panel`、`.chip`、`.btn`、`.data` 样式；不新增设计体系。
- 空状态文案、pending 期间的视觉反馈自行细化。
- 服务端不需要改动；若实现中发现 `subscribed` 回执缺少字段，再补最小服务端改动。

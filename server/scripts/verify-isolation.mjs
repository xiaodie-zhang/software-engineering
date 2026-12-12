// 订阅隔离端到端验证（R7 / FR3.5 的核心）：
// 两个 WebSocket 客户端订阅互不相交的子集，回放一场已入库比赛，
// 断言两者收到的数据流不相交、无泄漏。
//
// 前置：后端已启动（:4000），且已回填至少一个 session（默认 9523）。
// 运行：node scripts/verify-isolation.mjs   （或 npm run verify:isolation）
// 账号可用 F1_EMAIL / F1_PASS 覆盖；不存在时自动用该邮箱注册。

const BASE = process.env.BASE ?? 'http://localhost:4000';
const SESSION = Number(process.env.SESSION ?? 9523);
const EMAIL = process.env.F1_EMAIL ?? 'demo@racepulse.local';
const PASS = process.env.F1_PASS ?? 'Demo1234';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getToken() {
  let r = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: EMAIL, password: PASS }),
  });
  if (!r.ok) {
    r = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: EMAIL, password: PASS }),
    });
  }
  const j = await r.json();
  if (!r.ok) throw new Error('登录/注册失败：' + JSON.stringify(j));
  return j.token;
}

function connect(token, onEvent) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://${new URL(BASE).host}/ws?token=${encodeURIComponent(token)}`);
    ws.onopen = () => resolve(ws);
    ws.onerror = () => reject(new Error('WebSocket 连接失败'));
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.type === 'event') onEvent(m.event);
    };
  });
}

async function main() {
  const token = await getToken();
  const aEvents = []; // 车手 1 的遥测
  const bEvents = []; // 天气 + 赛事事件

  const wsA = await connect(token, (ev) => aEvents.push(ev));
  const wsB = await connect(token, (ev) => bEvents.push(ev));

  wsA.send(JSON.stringify({ action: 'subscribe', filter: { eventTypes: ['telemetry'], sessionKey: SESSION, driverNumber: 1 } }));
  wsB.send(JSON.stringify({ action: 'subscribe', filter: { eventTypes: ['weather', 'race_control'], sessionKey: SESSION } }));
  await sleep(500);

  const r = await fetch(`${BASE}/api/replay/start`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ sessionKey: SESSION, speed: 300, eventTypes: ['telemetry', 'weather', 'race_control'] }),
  });
  if (!r.ok) throw new Error('回放启动失败：' + (await r.text()));

  await sleep(4000);
  await fetch(`${BASE}/api/replay/stop`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
  wsA.close();
  wsB.close();

  const aTypes = new Set(aEvents.map((e) => e.type));
  const aDrivers = new Set(aEvents.map((e) => e.driverNumber));
  const bTypes = new Set(bEvents.map((e) => e.type));

  console.log(`客户端 A（订阅 driver 1 遥测）：${aEvents.length} 条，类型 ${[...aTypes]}，车手 ${[...aDrivers]}`);
  console.log(`客户端 B（订阅天气+事件）：${bEvents.length} 条，类型 ${[...bTypes]}`);

  const aLeak = aEvents.some((e) => e.type !== 'telemetry' || e.driverNumber !== 1);
  const bLeak = bEvents.some((e) => e.type !== 'weather' && e.type !== 'race_control');

  if (aLeak || bLeak || aEvents.length === 0 || bEvents.length === 0) {
    console.error('❌ 订阅隔离未通过：存在泄漏或某客户端未收到数据');
    process.exit(1);
  }
  console.log('✅ 订阅隔离通过：两个客户端收到不相交的数据子集');
}

main().catch((e) => { console.error('❌', e.message); process.exit(1); });

/* 模拟服务器：阶段 2、3 课程共用
   1. 奶茶店 API：https://api.naicha.shop/...
   2. 模拟大模型：https://api.deepseek.com/chat/completions（格式和 DeepSeek 官方一致，用规则模拟回答）
   课程编辑器里的 fetch 会先问这里，这里处理不了的才会发到真实网络。 */
{
const MENU = [
  { id: 1, name: '珍珠奶茶', price: 15, stock: 20 },
  { id: 2, name: '杨枝甘露', price: 18, stock: 5 },
  { id: 3, name: '柠檬茶', price: 12, stock: 30 },
  { id: 4, name: '芝士葡萄', price: 22, stock: 0 },
  { id: 5, name: '椰椰拿铁', price: 20, stock: 8 }
];
const DRINKS = MENU.map(m => m.name);
const CITIES = ['北京', '上海', '广州', '深圳', '杭州', '成都', '吉隆坡'];
const WEATHER = { 北京: ['晴', 3], 上海: ['多云', 9], 广州: ['小雨', 18], 深圳: ['阴', 20], 杭州: ['晴', 8], 成都: ['阴', 7], 吉隆坡: ['雷阵雨', 31] };
let orderNo = 1000;
const flaky = {};
const clone = v => JSON.parse(JSON.stringify(v));
const json = (status, body) => ({ status, body, headers: { 'content-type': 'application/json' } });
const wait = ms => new Promise(r => setTimeout(r, ms));
const getAuth = o => { const h = o.headers || {}; return h.Authorization || h.authorization || ''; };
const parseBody = o => { if (o.body == null) return null; if (typeof o.body !== 'string') return { __notString: true }; try { return JSON.parse(o.body); } catch (e) { return { __bad: true }; } };

/* ---------- 奶茶店 API ---------- */
async function shop(u, o) {
  const method = (o.method || 'GET').toUpperCase();
  const p = u.pathname;
  if (method === 'GET' && p === '/menu') return json(200, clone(MENU));
  let m = p.match(/^\/menu\/(\d+)$/);
  if (method === 'GET' && m) { const it = MENU.find(x => x.id === +m[1]); return it ? json(200, clone(it)) : json(404, { error: `没有编号为 ${m[1]} 的饮料` }); }
  if (method === 'GET' && p === '/search') { const q = u.searchParams.get('q') || ''; return json(200, clone(MENU.filter(x => x.name.includes(q)))); }
  if (method === 'GET' && p === '/stock') { const name = u.searchParams.get('drink') || ''; const it = MENU.find(x => x.name === name); return it ? json(200, { drink: it.name, stock: it.stock }) : json(404, { error: `没有“${name}”这款饮料` }); }
  if (method === 'GET' && p === '/slow') { await wait(3000); return json(200, { message: '终于好了（这个接口要 3 秒）' }); }
  if (method === 'GET' && p === '/flaky') { const k = u.searchParams.get('id') || 'x'; flaky[k] = (flaky[k] || 0) + 1; return flaky[k] % 3 === 1 ? json(500, { error: '服务器开小差了，请重试' }) : json(200, { message: `第 ${flaky[k]} 次请求成功了` }); }
  if (p === '/orders') {
    if (method !== 'POST') return json(405, { error: '下单要用 POST' });
    const auth = getAuth(o);
    if (!/^Bearer\s+sk-\S+/.test(auth)) return json(401, { error: '没有提供有效的 API Key。请在 headers 里加上 Authorization: Bearer sk-……' });
    const b = parseBody(o);
    if (!b || b.__bad) return json(400, { error: '请求的 body 不是合法的 JSON。记得用 JSON.stringify()' });
    if (b.__notString) return json(400, { error: 'body 要先用 JSON.stringify() 变成字符串' });
    const it = MENU.find(x => x.name === b.drink);
    if (!it) return json(400, { error: `没有“${b.drink}”这款饮料` });
    const count = Number(b.count || 1);
    if (!Number.isInteger(count) || count < 1) return json(400, { error: 'count 要是正整数' });
    if (it.stock < count) return json(409, { error: `${it.name}${it.stock === 0 ? '卖完了' : `只剩 ${it.stock} 杯`}` });
    return json(201, { orderId: ++orderNo, drink: it.name, count, total: it.price * count, status: '制作中' });
  }
  return json(404, { error: `没有这个地址：${p}` });
}

/* ---------- 天气 API（工具调用练习用） ---------- */
function weather(u) {
  const city = u.searchParams.get('city') || '';
  const w = WEATHER[city];
  return w ? json(200, { city, weather: w[0], temp: w[1] }) : json(404, { error: `查不到“${city}”的天气` });
}

/* ---------- 模拟大模型 ---------- */
const CN = { 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
const findDrink = t => DRINKS.find(d => t.includes(d)) || DRINKS.find(d => t.includes(d.slice(0, 2))) || null;
const findCount = t => { const m = t.match(/(\d+)\s*杯/) || t.match(/([一两二三四五六七八九十])\s*杯/); if (!m) return /来一|要一/.test(t) ? 1 : null; return CN[m[1]] || +m[1]; };
const findSweet = t => (t.match(/(无糖|少糖|半糖|全糖|多糖|正常糖)/) || [])[1] || '正常糖';
const findIce = t => (t.match(/(去冰|少冰|正常冰|多冰|热的|温的)/) || [])[1] || '正常冰';
const intents = t => ({
  menu: /菜单|有什么|有哪些|推荐|都有/.test(t),
  stock: /还有|库存|卖完|有没有|还剩/.test(t),
  price: /多少钱|价格|几块|多少元/.test(t),
  order: /下单|来[一两二三四五\d]|买|要[一两二三四五\d]+杯|帮我点|点一/.test(t),
  weather: /天气|下雨|温度|冷不冷|热不热/.test(t),
  calc: /[+＋加]|乘|[*×]|一共多少/.test(t) && /\d/.test(t)
});
let callSeq = 0;
const toolCall = (name, args) => ({ id: 'call_' + (++callSeq), type: 'function', function: { name, arguments: JSON.stringify(args) } });
function pickTool(tools, kind) {
  const names = tools.map(t => t.function && t.function.name).filter(Boolean);
  const want = { menu: /menu/i, stock: /stock|inventory/i, price: /price/i, order: /order/i, weather: /weather/i, calc: /calc|add|sum|multiply|math/i }[kind];
  return names.find(n => want.test(n)) || null;
}
const menuLine = arr => arr.map(x => `${x.name} ${x.price} 元`).join('、');
function describeTool(name, content) {
  let d; try { d = JSON.parse(content); } catch (e) { d = content; }
  if (d && typeof d === 'object' && !Array.isArray(d) && d.error) return `抱歉，没办到：${d.error}`;
  if (typeof d === 'string' && /error|错误|失败|超时/i.test(d)) return `抱歉，出了点问题：${d}`;
  if (/menu/i.test(name) && Array.isArray(d)) return `我们现在有：${menuLine(d)}。`;
  if (/stock/i.test(name) && d && d.drink != null) return d.stock > 0 ? `${d.drink}还有 ${d.stock} 杯。` : `${d.drink}已经卖完了，要不要换一款？`;
  if (/price/i.test(name) && d && d.price != null) return `${d.drink || d.name}是 ${d.price} 元一杯。`;
  if (/order/i.test(name) && d && d.orderId) return `已经帮你下单：${d.drink} ${d.count} 杯，共 ${d.total} 元，订单号 ${d.orderId}，${d.status}。`;
  if (/weather/i.test(name) && d && d.weather) return `${d.city}现在${d.weather}，${d.temp}°C。`;
  return `查到的结果是：${typeof d === 'string' ? d : JSON.stringify(d)}`;
}
function think(body) {
  const msgs = body.messages, tools = Array.isArray(body.tools) ? body.tools : [];
  const sys = msgs.filter(m => m.role === 'system').map(m => String(m.content || '')).join('\n');
  const users = msgs.filter(m => m.role === 'user');
  const lastUser = String((users.at(-1) || {}).content || '');
  const last = msgs.at(-1);
  const hot = (body.temperature ?? 1) >= 1.2;
  const flip = () => hot && Math.random() < 0.3;

  /* 1. 刚收到工具结果：要么继续调用下一个工具，要么用结果回答 */
  if (last.role === 'tool') {
    const lastAsk = [...msgs].reverse().find(m => m.role === 'assistant' && m.tool_calls);
    const results = [];
    for (let i = msgs.lastIndexOf(lastAsk) + 1; i < msgs.length; i++) {
      const m = msgs[i]; if (m.role !== 'tool') continue;
      const call = (lastAsk.tool_calls || []).find(c => c.id === m.tool_call_id);
      results.push({ name: call ? call.function.name : '', content: String(m.content) });
    }
    const it = intents(lastUser), drink = findDrink(lastUser);
    const called = new Set(msgs.filter(m => m.role === 'assistant' && m.tool_calls).flatMap(m => m.tool_calls.map(c => c.function.name)));
    const orderTool = pickTool(tools, 'order');
    const stockRes = results.find(r => /stock/i.test(r.name));
    if (it.order && orderTool && !called.has(orderTool) && stockRes) {
      let s; try { s = JSON.parse(stockRes.content); } catch (e) {}
      if (s && s.stock > 0) return { tool_calls: [toolCall(orderTool, { drink: drink || s.drink, count: findCount(lastUser) || 1 })] };
    }
    return { content: results.map(r => describeTool(r.name, r.content)).join('\n') };
  }

  /* 2. 有工具可用：判断要不要调用 */
  if (tools.length && last.role === 'user') {
    const it = intents(lastUser), drink = findDrink(lastUser);
    const calls = [];
    if (it.weather) {
      const tn = pickTool(tools, 'weather');
      const cities = CITIES.filter(c => lastUser.includes(c));
      if (tn && cities.length) cities.forEach(c => calls.push(toolCall(tn, { city: c })));
      else if (tn) return { content: '你想查哪个城市的天气？' };
    } else if (it.calc && pickTool(tools, 'calc')) {
      const nums = (lastUser.match(/\d+(\.\d+)?/g) || []).map(Number);
      const tn = pickTool(tools, 'calc');
      const op = /乘|[*×]/.test(lastUser) ? 'multiply' : 'add';
      if (nums.length >= 2) calls.push(toolCall(tn, { a: nums[0], b: nums[1], op }));
    } else if (it.menu && pickTool(tools, 'menu')) {
      calls.push(toolCall(pickTool(tools, 'menu'), {}));
    } else if ((it.stock || it.order) && drink && pickTool(tools, 'stock')) {
      calls.push(toolCall(pickTool(tools, 'stock'), { drink }));
    } else if (it.order && drink && pickTool(tools, 'order')) {
      calls.push(toolCall(pickTool(tools, 'order'), { drink, count: findCount(lastUser) || 1 }));
    } else if (it.price && drink && pickTool(tools, 'price')) {
      calls.push(toolCall(pickTool(tools, 'price'), { drink }));
    } else if ((it.stock || it.order || it.price) && !drink) {
      return { content: '你想要哪一款饮料呢？' };
    }
    if (calls.length) {
      if (flip()) return { content: `我猜${drink || '这个'}应该没问题吧。（高温度下模型有时会偷懒，不调用工具直接瞎猜）` };
      return { tool_calls: calls };
    }
  }

  /* 3. 要求输出 JSON：提取订单信息 */
  if (/json/i.test(sys + lastUser)) {
    const data = { drink: findDrink(lastUser), count: findCount(lastUser) || 1, sweet: findSweet(lastUser), ice: findIce(lastUser) };
    const s = JSON.stringify(data);
    if (body.response_format && body.response_format.type === 'json_object') return { content: s };
    if (flip()) return { content: `好的！{"drink": "${data.drink}", "count": ${data.count}, "sweet": "${data.sweet}"` };
    return { content: '好的，这是我提取的信息：\n```json\n' + JSON.stringify(data, null, 2) + '\n```' };
  }

  /* 4. 普通聊天 */
  const name = (sys.match(/你(?:叫|是)([^\s，。,.、]{1,8})/) || [])[1];
  const isShop = /奶茶/.test(sys);
  if (/我叫什么|我的名字/.test(lastUser)) {
    const said = users.slice(0, -1).map(m => String(m.content).match(/我叫([^\s，。,.！!？?]{1,6})/)).find(Boolean);
    return { content: said ? `你叫${said[1]}。` : '你还没告诉我你的名字呢。' };
  }
  const intro = lastUser.match(/我叫([^\s，。,.！!？?]{1,6})/);
  if (intro) return { content: `你好，${intro[1]}！很高兴认识你。` };
  if (/你是谁|你叫什么/.test(lastUser)) return { content: name ? `我是${name}${isShop ? '，奶茶店的小助手' : ''}。` : '我是一个模拟的大模型，用来帮你学习怎么调用 API。' };
  if (/你好|您好|hi|hello|嗨/i.test(lastUser)) return { content: name ? `你好！我是${name}，${isShop ? '想喝点什么？' : '有什么可以帮你？'}` : (isShop ? '你好！欢迎光临，想喝点什么？' : '你好！有什么可以帮你？') };
  if (isShop && /推荐|喝什么/.test(lastUser)) return { content: '推荐杨枝甘露，今天的芒果特别甜！' };
  if (isShop && findDrink(lastUser) && intents(lastUser).price) { const d = MENU.find(x => x.name === findDrink(lastUser)); return { content: `${d.name}是 ${d.price} 元一杯。` }; }
  if (/一句话|简短|短一点/.test(sys) && lastUser.length) return { content: `收到：${lastUser.slice(0, 20)}` };
  return { content: `（模拟模型）我收到了你的问题：「${lastUser.slice(0, 60)}」。真实的大模型会根据它学过的知识给出更自然、更丰富的回答。` };
}
async function deepseek(u, o) {
  const auth = getAuth(o);
  if (!/^Bearer\s+\S+/.test(auth)) return json(401, { error: { message: 'Authentication Fails (no such user / missing API key)', type: 'authentication_error' } });
  if ((o.method || 'GET').toUpperCase() !== 'POST') return json(405, { error: { message: 'Method Not Allowed. Use POST.' } });
  const b = parseBody(o);
  if (!b || b.__bad || b.__notString) return json(400, { error: { message: 'Failed to deserialize the JSON body. Did you use JSON.stringify()?', type: 'invalid_request_error' } });
  if (!['deepseek-flash', 'deepseek-v4-pro'].includes(b.model)) return json(400, { error: { message: `Model Not Exist: ${b.model}（课程里用 deepseek-flash）`, type: 'invalid_request_error' } });
  if (!Array.isArray(b.messages) || !b.messages.length) return json(400, { error: { message: 'messages must be a non-empty array', type: 'invalid_request_error' } });
  for (const m of b.messages) if (!['system', 'user', 'assistant', 'tool'].includes(m.role)) return json(400, { error: { message: `Invalid role: ${m.role}`, type: 'invalid_request_error' } });
  await wait(60 + Math.random() * 60);
  const out = think(b);
  const message = { role: 'assistant', content: out.content ?? null };
  if (out.tool_calls) message.tool_calls = out.tool_calls;
  const pt = JSON.stringify(b.messages).length >> 1, ct = String(out.content || JSON.stringify(out.tool_calls || '')).length;
  return json(200, { id: 'chatcmpl-mock' + Date.now(), object: 'chat.completion', created: Math.floor(Date.now() / 1000), model: b.model, choices: [{ index: 0, message, finish_reason: out.tool_calls ? 'tool_calls' : 'stop' }], usage: { prompt_tokens: pt, completion_tokens: ct, total_tokens: pt + ct } });
}

window.MOCK_SERVER = async (url, o = {}) => {
  let u; try { u = new URL(url); } catch (e) { return null; }
  if (u.host === 'api.naicha.shop') return shop(u, o);
  if (u.host === 'api.weather.mock') return weather(u);
  if (u.host === 'api.deepseek.com' && /\/chat\/completions$/.test(u.pathname)) return deepseek(u, o);
  return null;
};
window.MOCK_DATA = { MENU };
window.MOCK_INTERNAL = { findDrink, findCount, findSweet, intents, pickTool, describeTool, think, shop, deepseek };
}

/* 阶段 3 共用的准备代码（会放进每个编辑器的最前面，你看不到但可以直接用）
   S3.base：callLLM、API_KEY、wait、MENU_NAMES
   S3.agents：评测和回归课用的参考 Agent（agentV1 / agentV2 / agentV3） */
window.S3 = {};
S3.base = `
const API_KEY = "sk-course-demo";
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const MENU_NAMES = ["珍珠奶茶", "杨枝甘露", "柠檬茶", "芝士葡萄", "椰椰拿铁"];
async function callLLM(messages, options = {}) {
  const body = { model: "deepseek-flash", messages };
  for (const k in options) body[k] = options[k];
  const res = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": \`Bearer \${API_KEY}\` },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (!res.ok) throw new Error("模型调用失败：" + (data.error && data.error.message));
  return data.choices[0].message;
}
`;
S3.agents = S3.base + `
const DEF_MENU = { type: "function", function: { name: "get_menu", description: "查看奶茶店的完整菜单和价格", parameters: { type: "object", properties: {}, required: [] } } };
const DEF_STOCK = { type: "function", function: { name: "check_stock", description: "查询某款饮料还剩几杯", parameters: { type: "object", properties: { drink: { type: "string", description: "饮料名字" } }, required: ["drink"] } } };
const DEF_PRICE = { type: "function", function: { name: "get_price", description: "查询某款饮料的价格", parameters: { type: "object", properties: { drink: { type: "string" } }, required: ["drink"] } } };
const DEF_ORDER = { type: "function", function: { name: "place_order", description: "下单。下单前应该先查库存", parameters: { type: "object", properties: { drink: { type: "string" }, count: { type: "integer" } }, required: ["drink", "count"] } } };
const IMPL = {
  get_menu: async () => { const r = await fetch("https://api.naicha.shop/menu"); return await r.json(); },
  check_stock: async (a) => { const r = await fetch("https://api.naicha.shop/stock?drink=" + encodeURIComponent(a.drink)); return await r.json(); },
  get_price: async (a) => { const r = await fetch("https://api.naicha.shop/menu"); const m = await r.json(); const it = m.find(x => x.name === a.drink); return it ? { drink: it.name, price: it.price } : { error: "没有这款饮料" }; },
  place_order: async (a) => { const r = await fetch("https://api.naicha.shop/orders", { method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + API_KEY }, body: JSON.stringify({ drink: a.drink, count: a.count }) }); return await r.json(); }
};
async function agentCore(text, cfg) {
  const messages = [{ role: "system", content: cfg.system }, { role: "user", content: text }];
  const steps = [];
  for (let i = 0; i < 6; i++) {
    const msg = await callLLM(messages, { tools: cfg.defs, temperature: cfg.temperature ?? 0.2 });
    messages.push(msg);
    if (!msg.tool_calls) return { answer: msg.content, steps };
    for (const call of msg.tool_calls) {
      const name = call.function.name;
      steps.push(name);
      const fn = IMPL[name];
      const result = fn ? await fn(JSON.parse(call.function.arguments || "{}")) : { error: "没有这个工具" };
      messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
    }
  }
  return { answer: "步骤太多，已停止", steps };
}
const agentV1 = (text, opts = {}) => agentCore(text, { system: "你是点单助手，可以查菜单、查库存、下单。", defs: [DEF_MENU, DEF_STOCK, DEF_ORDER], temperature: opts.temperature });
const agentV2 = (text, opts = {}) => agentCore(text, { system: "你是点单助手，可以查菜单、查价格、下单。为了省钱，去掉了查库存。", defs: [DEF_MENU, DEF_PRICE, DEF_ORDER], temperature: opts.temperature });
const agentV3 = (text, opts = {}) => agentCore(text, { system: "你是点单助手，可以查菜单、查库存、查价格、下单。下单前先查库存。", defs: [DEF_MENU, DEF_STOCK, DEF_PRICE, DEF_ORDER], temperature: opts.temperature });
const agent = agentV1;
`;

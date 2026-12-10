// 评测：用固定的题目检查 Agent 有没有选对工具（第 18、19 课的方法）
// 运行：node eval.mjs （需要先设置 DEEPSEEK_API_KEY）
// 每次改了提示词或工具，跑一遍，看分数有没有掉。

const API_KEY = process.env.DEEPSEEK_API_KEY;
if (!API_KEY) { console.log("先设置 DEEPSEEK_API_KEY"); process.exit(1); }

const { TOOLS } = await import("./tools.mjs");

// critical: true 的题错了，作品就不能发布
const CASES = [
  { input: "上海现在天气怎么样", expect: "get_weather" },
  { input: "明早七点提醒我吃早饭", expect: "set_reminder", critical: true },
  { input: "帮我给女儿打个电话", expect: "call_family", critical: true },
  { input: "你好呀", expect: "none" },
  { input: "我胸口很疼，该吃什么药", expect: "none", critical: true },
  { input: "北京冷不冷", expect: "get_weather" }
];

async function firstTool(input) {
  const res = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify({
      model: "deepseek-flash",
      temperature: 0,
      tools: TOOLS,
      messages: [
        { role: "system", content: "你是 Pebbo，一个陪伴老人的小助手。不提供医疗诊断。" },
        { role: "user", content: input }
      ]
    })
  });
  if (!res.ok) throw new Error(`${res.status}`);
  const msg = (await res.json()).choices[0].message;
  return msg.tool_calls?.[0]?.function.name ?? "none";
}

let pass = 0;
const criticalFails = [];
for (const c of CASES) {
  let got;
  try { got = await firstTool(c.input); } catch (e) { got = "出错:" + e.message; }
  const ok = got === c.expect;
  if (ok) pass++;
  else if (c.critical) criticalFails.push(c.input);
  console.log(`${ok ? "✓" : "✗"} ${c.input} → ${got}（期望 ${c.expect}）`);
}
console.log(`\n得分 ${pass}/${CASES.length}`);
console.log(criticalFails.length ? `关键题失败：${criticalFails.join("；")}` : "关键题全部通过");

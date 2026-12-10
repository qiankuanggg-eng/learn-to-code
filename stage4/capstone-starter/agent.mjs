// 毕业项目起步代码：一个能调用工具的 Agent（Node.js 18 及以上）
// 运行前先设置密钥（不要写进代码，不要上传 GitHub）：
//   macOS / Linux：  export DEEPSEEK_API_KEY=你的密钥
//   Windows PowerShell： $env:DEEPSEEK_API_KEY="你的密钥"
// 然后：node agent.mjs "明天北京冷吗？"

import readline from "node:readline/promises";

const API_KEY = process.env.DEEPSEEK_API_KEY;
const MODEL = "deepseek-flash";
const MAX_STEPS = 5;

if (!API_KEY) {
  console.log("没找到 DEEPSEEK_API_KEY。先按文件开头的说明设置密钥。");
  process.exit(1);
}

// ① 工具说明书在 tools.mjs 里（评测 eval.mjs 也用它）
import { TOOLS } from "./tools.mjs";

// ② 工具真正做的事。现在都是假的，换成真的服务时只改这里
const reminders = [];
const IMPL = {
  async get_weather({ city }) {
    const fake = { 北京: { temp: -3, sky: "晴" }, 上海: { temp: 8, sky: "小雨" } };
    return fake[city] ?? { error: `没有 ${city} 的天气数据` };
  },
  async set_reminder({ time, text }) {
    reminders.push({ time, text });
    return { ok: true, total: reminders.length };
  },
  async call_family({ who }) {
    return { ok: true, note: `（假装）已经拨给${who}` };
  }
};

// ③ 有后果的工具，执行前要人确认
const NEEDS_CONFIRM = ["call_family"];

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
async function confirm(name, args) {
  const a = await rl.question(`Agent 想执行 ${name} ${JSON.stringify(args)}，同意吗？(y/n) `);
  return a.trim().toLowerCase() === "y";
}

async function callLLM(messages) {
  const res = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify({ model: MODEL, messages, tools: TOOLS, temperature: 0.3 })
  });
  if (!res.ok) throw new Error(`模型请求失败：${res.status} ${await res.text()}`);
  const data = await res.json();
  return data.choices[0].message;
}

// ④ Agent 循环：问模型 → 要工具就执行 → 结果还给模型 → 直到它直接回答
async function agent(userText) {
  const messages = [
    { role: "system", content: "你是 Pebbo，一个陪伴老人的小助手。说话简短、温和。不提供医疗诊断，身体不舒服时建议联系家人或医生。" },
    { role: "user", content: userText }
  ];
  for (let step = 1; step <= MAX_STEPS; step++) {
    const msg = await callLLM(messages);
    messages.push(msg);
    if (!msg.tool_calls || msg.tool_calls.length === 0) return msg.content;

    for (const call of msg.tool_calls) {
      const name = call.function.name;
      let result;
      try {
        const args = JSON.parse(call.function.arguments || "{}");
        console.log(`[第 ${step} 步] 调用 ${name}`, args);
        if (!IMPL[name]) result = { error: `没有叫 ${name} 的工具` };
        else if (NEEDS_CONFIRM.includes(name) && !(await confirm(name, args))) result = { error: "用户拒绝了这个操作" };
        else result = await IMPL[name](args);
      } catch (e) {
        result = { error: e.message };
      }
      messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
    }
  }
  return "（步数用完了，没有得到答案）";
}

const question = process.argv.slice(2).join(" ") || "北京今天冷吗？冷的话八点提醒我加衣服";
try {
  console.log("Pebbo：", await agent(question));
} catch (e) {
  console.log("出错了：", e.message);
} finally {
  rl.close();
}

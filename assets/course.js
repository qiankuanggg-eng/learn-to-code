/* 从零学编程 · 课程引擎
   每一课在 window.LESSON 里写内容数据，这个文件负责：编辑器、运行代码、报错解释、练习判分、分层提示、测验、小作品、进度。 */
{
const L = window.LESSON;
const $ = s => document.querySelector(s);
const PFX = 'zero-' + L.id + '-';
const store = {
  get(k, d) { try { const v = localStorage.getItem(PFX + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(PFX + k, JSON.stringify(v)); } catch (e) {} }
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- 运行代码 ---------- */
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const fmt = v => {
  if (typeof v === 'string') return v;
  if (v === undefined) return 'undefined';
  if (typeof v === 'function') return '[函数 ' + (v.name || '匿名') + ']';
  if (v instanceof Promise) return 'Promise { 还没等到结果 }';
  if (v instanceof Error) return v.name + ': ' + v.message;
  try { const j = JSON.stringify(v); return j === undefined ? String(v) : j; } catch (e) { return String(v); }
};
const guardLoops = code => code
  .replace(/\b(for\s*\([^{}]*\)|while\s*\([^{}]*\))\s*\{/g, '$1 {__g();')
  .replace(/\bdo\s*\{/g, 'do {__g();');
const sub = (code, ov) => {
  for (const [k, v] of Object.entries(ov || {})) {
    code = code.replace(new RegExp('\\b(let|const|var)\\s+' + k + '\\s*=\\s*[^;\\n]+'), '$1 ' + k + ' = ' + JSON.stringify(v));
  }
  return code;
};
async function run(code, opt = {}) {
  const logs = [];
  let err = null, vals = {}, pending = 0, live = opt.onLog || (() => {});
  let cut = false, sched = false;
  const push = (...a) => {
    if (logs.length >= 1000) { if (!cut) { cut = true; logs.push('……输出太多，后面的不再显示'); } return; }
    logs.push(a.map(fmt).join(' '));
    if (!sched) { sched = true; setTimeout(() => { sched = false; live(logs); }, 30); }
  };
  const con = { log: push, info: push, warn: push, error: push };
  const timers = [];
  const st = (fn, ms, ...a) => { pending++; const id = setTimeout(() => { pending--; try { fn(...a); } catch (e) { err = err || e; } }, Math.min(+ms || 0, 8000)); timers.push(id); return id; };
  const ct = id => { if (timers.includes(id)) { clearTimeout(id); pending = Math.max(0, pending - 1); } };
  let count = 0;
  const __g = () => { if (++count > 200000) throw new Error('LOOP_LIMIT'); };
  const want = opt.want || [];
  const tail = want.map(v => JSON.stringify(v) + ':await (async()=>{try{return ' + v + '}catch(e){return undefined}})()').join(',');
  const body = (L.prelude || '') + '\n' + guardLoops(sub(code, opt.overrides)) + '\n;return {' + tail + '}';
  try {
    const fn = new AsyncFunction('console', 'setTimeout', 'clearTimeout', '__g', 'fetch', body);
    vals = (await fn(con, st, ct, __g, courseFetch)) || {};
  } catch (e) { err = e; }
  const t0 = Date.now();
  while (pending > 0 && Date.now() - t0 < 9000) await new Promise(r => setTimeout(r, 40));
  live = () => {};
  return { logs, err, vals };
}

const mkRes = (h, url) => {
  const text = typeof h.body === 'string' ? h.body : JSON.stringify(h.body);
  return {
    ok: h.status >= 200 && h.status < 300, status: h.status, url,
    statusText: ({ 200: 'OK', 201: 'Created', 400: 'Bad Request', 401: 'Unauthorized', 404: 'Not Found', 405: 'Method Not Allowed', 409: 'Conflict', 500: 'Internal Server Error' })[h.status] || '',
    headers: { get: k => (h.headers || {})[String(k).toLowerCase()] ?? null },
    json: async () => JSON.parse(text),
    text: async () => text
  };
};
async function courseFetch(url, o = {}) {
  await new Promise(r => setTimeout(r, 120));
  const srv = window.MOCK_SERVER;
  const h = srv ? await srv(String(url), o || {}) : null;
  if (h) return mkRes(h, String(url));
  try { return await fetch(url, o); } catch (e) { throw new TypeError('Failed to fetch（网络请求失败）：' + url); }
}

/* ---------- 报错解释 ---------- */
const HELP = [
  [/Failed to fetch/, '网络请求没发出去：可能是网址写错了、没联网，或者对方网站不允许网页直接访问（CORS）。本课用到的地址都是课程内置的模拟服务器，检查网址有没有拼错。'],
  [/is not valid JSON|in JSON|JSON at position|Unexpected end of JSON|Bad control character/, 'JSON 解析失败：要解析的文字不是合法的 JSON。常见原因：用了单引号、属性名没加双引号、最后多了逗号，或者文字里混着别的说明（比如 ```json）。先把它打印出来看看长什么样。'],
  [/\.json is not a function/, '.json() 是 fetch 返回的 response 才有的方法。检查你是不是对已经解析好的数据又调用了一次 .json()。'],
  [/LOOP_LIMIT/, '循环跑了 20 万次还没停，多半是死循环。检查：循环条件最后会不会变成 false？循环里有没有让计数变量变化（比如 i++）？'],
  [/is not defined/, '用了一个不存在的名字。检查有没有打错（大小写也算），或者是不是忘了先用 let / const / function 创建它。'],
  [/Assignment to constant/, '你想修改一个 const 变量。要么改用 let，要么别去改它。'],
  [/has already been declared/, '同一个名字被创建了两次。let / const 只在第一次写，之后直接用名字赋值。'],
  [/is not a function/, '你把一个不是函数的东西当函数调用了（后面加了括号）。检查名字有没有打错，或者它本来就是个变量。'],
  [/Cannot read propert(y|ies) of (undefined|null)/, '你想从“空的东西”（undefined 或 null）里取属性。通常是数组下标越界、对象属性名打错，或者函数忘了 return。往前找这个值是从哪来的。'],
  [/is not iterable/, 'for...of 只能遍历数组这类“一串东西”。检查你遍历的是不是数组。'],
  [/await is only valid/, 'await 只能写在 async 函数里面（或者这个编辑器的最外层）。给外面的函数加上 async。'],
  [/Unexpected token|Invalid or unexpected token|missing \) after|Unexpected end of input|Unterminated/, '语法错误：通常是少了引号、括号或大括号没配对，或者用了中文标点（中文引号、括号、分号、逗号都不行）。'],
  [/Unexpected identifier|Unexpected string|Unexpected number/, '语法错误：两个东西挨在一起电脑看不懂。常见原因：少了运算符或逗号、引号没闭合、关键字拼错。'],
  [/Illegal return/, 'return 只能写在函数里面。']

];
const CAPS = /\b(Let|Const|If|Else|For|While|Function|Return|Console|Typeof|True|False|Async|Await)\b/;
function explain(err, code) {
  const cap = (code || '').match(CAPS);
  if (cap && !/LOOP_LIMIT/.test(err.message)) return `你写了大写的 ${cap[1]}。编程区分大小写，要写成小写的 ${cap[1].toLowerCase()}。报错指的位置有时在真正出错的地方后面，要往前看一点。`;
  const h = HELP.find(([re]) => re.test(err.message));
  return h ? h[1] : '';
}
function render(out, r, code) {
  let h = r.logs.map(esc).join('\n');
  if (!r.logs.length && !r.err) h = '<span class="m">（没有输出。想看到东西，要用 console.log）</span>';
  if (r.err) {
    const msg = /LOOP_LIMIT/.test(r.err.message) ? '停止：循环次数太多' : r.err.name + ': ' + r.err.message;
    const hp = explain(r.err, code);
    h += (h ? '\n' : '') + `<span class="e">${esc(msg)}</span>` + (hp ? `\n<span class="h">怎么看：${esc(hp)}</span>` : '');
  }
  out.innerHTML = h;
}

/* ---------- 编辑器 ---------- */
const saved = store.get('code', {});
const passed = new Set(store.get('passed', []));
const onCodeChange = {};
function makeEditor(host, key, cfg, ex) {
  const code = saved[key] ?? cfg.c;
  host.innerHTML = `<div class="hd"><b>${esc(cfg.t)}</b><span>可以直接改代码 · Ctrl+Enter 运行</span></div>${cfg.g ? `<div class="guess"><label>${esc(cfg.g)}<br><input placeholder="把你的猜测写在这里，再运行" data-gk="${key}" value="${esc(store.get('g-' + key, ''))}"></label></div>` : ''}<textarea class="ed" spellcheck="false" autocapitalize="off" aria-label="代码编辑器：${esc(cfg.t)}"></textarea><div class="acts"><button class="run">运行</button>${ex ? '<button class="sub chk">检查答案</button>' : ''}<button class="sub rst">恢复原样</button></div><pre class="out" aria-live="polite"><span class="m">点“运行”看结果</span></pre>${ex ? '<div class="res" aria-live="polite"></div>' : ''}`;
  const ta = host.querySelector('textarea'), out = host.querySelector('.out'), res = host.querySelector('.res');
  ta.value = code; ta.rows = Math.max(4, code.split('\n').length + 1);
  ta.addEventListener('input', () => { saved[key] = ta.value; store.set('code', saved); onCodeChange[key]?.(ta.value); });
  ta.addEventListener('keydown', e => {
    if (e.key === 'Tab') { e.preventDefault(); ta.setRangeText('  ', ta.selectionStart, ta.selectionEnd, 'end'); }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); host.querySelector('.run').click(); }
  });
  host.querySelector('.run').addEventListener('click', async () => {
    out.innerHTML = '<span class="m">运行中…</span>';
    const r = await run(ta.value, { onLog: l => { out.textContent = l.join('\n'); } });
    render(out, r, ta.value);
  });
  host.querySelector('.rst').addEventListener('click', () => {
    ta.value = cfg.c; delete saved[key]; store.set('code', saved);
    out.innerHTML = '<span class="m">已恢复，点“运行”看结果</span>';
    if (res) { res.className = 'res'; res.textContent = ''; }
    onCodeChange[key]?.(ta.value);
  });
  const gi = host.querySelector('[data-gk]'); if (gi) gi.addEventListener('input', () => store.set('g-' + key, gi.value));
  if (ex) host.querySelector('.chk').addEventListener('click', async () => {
    res.className = 'res'; res.textContent = '检查中…';
    const r = await run(ta.value, { want: ex.want });
    render(out, r, ta.value);
    let v;
    try { v = await ex.check({ code: ta.value, r, run: (ov, want) => run(ta.value, { overrides: ov, want }) }); } catch (e) { v = '检查时出错：' + e.message; }
    if (v === true) { res.className = 'res ok'; res.textContent = '✓ 通过！'; passed.add(key); }
    else { res.className = 'res no'; res.textContent = '还没对：' + v; passed.delete(key); }
    store.set('passed', [...passed]); drawEx();
  });
  return ta;
}
document.querySelectorAll('[data-ed]').forEach(h => makeEditor(h, h.dataset.ed, L.ED[h.dataset.ed]));

/* ---------- 练习（分层提示） ---------- */
const EX = L.EX || [];
const shown = store.get('hints', {});
if ($('#exs')) {
  $('#exs').innerHTML = EX.map((e, i) => `<div class="ex" id="ex${i}"><div class="q"><b>${e.ch ? '挑战题（选做）' : '练习 ' + (i + 1)}：${esc(e.t)}</b><br>${esc(e.d)}</div><div class="box" id="exb${i}"></div><div class="hints" id="hs${i}"></div></div>`).join('');
  EX.forEach((e, i) => { makeEditor($('#exb' + i), 'ex' + i, { t: e.ch ? '挑战题' : '练习 ' + (i + 1), c: e.c }, e); drawHints(i); });
}
function drawHints(i) {
  const e = EX[i], n = shown[i] || 0, tiers = [...(e.hints || []), null];
  let h = '';
  for (let k = 0; k < n && k < tiers.length; k++) {
    h += tiers[k] === null ? `<div><b>答案</b>（先自己敲一遍，别复制）</div><pre class="out">${esc(e.ans)}</pre>` : `<div class="ht"><b>提示 ${k + 1}：</b>${esc(tiers[k])}</div>`;
  }
  if (n < tiers.length) h += `<button class="hb" data-h="${i}">${n < tiers.length - 1 ? `卡住了？看提示 ${n + 1}` : '还是不会？看答案'}</button>`;
  $('#hs' + i).innerHTML = h;
}
document.addEventListener('click', e => {
  const b = e.target.closest('.hb'); if (!b) return;
  const i = +b.dataset.h; shown[i] = (shown[i] || 0) + 1; store.set('hints', shown); drawHints(i);
});
const coreEx = () => EX.map((e, i) => [e, i]).filter(([e]) => !e.ch);
function drawEx() {
  if (!$('#exs')) return;
  EX.forEach((e, i) => $('#ex' + i).classList.toggle('pass', passed.has('ex' + i)));
  const core = coreEx(), n = core.filter(([e, i]) => passed.has('ex' + i)).length, ch = EX.map((e, i) => [e, i]).filter(([e]) => e.ch);
  $('#exsum').innerHTML = `练习已通过 <b>${n} / ${core.length}</b>${n === core.length ? '，可以进入测验了。' : `，${core.length} 道都通过再进入测验。`}` + (ch.length ? ` 挑战题：${ch.every(([e, i]) => passed.has('ex' + i)) ? '<b>已完成</b>' : '选做，做不出来不影响进度'}` : '');
  drawAll();
}

/* ---------- 错题本（所有课共用） ---------- */
const WB = 'zero-wrongbook';
function recordWrong(kind, i, q) {
  try {
    const list = JSON.parse(localStorage.getItem(WB) || '[]');
    const id = L.id + '-' + kind + '-' + i;
    if (!list.some(x => x.id === id)) list.push({ id, lesson: L.title || L.id, href: location.pathname.split('/').slice(-2).join('/'), q: q[0], opts: q[1], ans: q[2], why: q[3], at: Date.now() });
    localStorage.setItem(WB, JSON.stringify(list));
  } catch (e) {}
}

/* ---------- 热身题 ---------- */
const W = L.warm || [];
let warmAns = store.get('warm', {});
function drawWarm() {
  if (!$('#warmq')) return;
  $('#warmq').innerHTML = W.map((q, i) => { const a = warmAns[i]; return `<div class="qq"><div class="t">${i + 1}. ${esc(q[0])}</div>${q[1].map((o, j) => `<button class="opt ${a != null && j === q[2] ? 'right' : ''} ${a === j && j !== q[2] ? 'wrong' : ''}" data-w="${i}" data-o="${j}">${esc(o)}</button>`).join('')}${a != null ? `<div class="why"><b style="color:${a === q[2] ? 'var(--ok)' : 'var(--bad)'}">${a === q[2] ? '没忘，很好。' : '这题忘了，已经放进错题本。'}</b>${esc(q[3])}</div>` : ''}</div>`; }).join('');
  const n = Object.keys(warmAns).length, c = Object.entries(warmAns).filter(([i, a]) => W[i] && W[i][2] === a).length;
  $('#warmsum').innerHTML = n < W.length ? `已答 ${n} / ${W.length}` : `热身完成：${c} / ${W.length} 答对。${c < W.length ? '答错的题已经放进<a href="../review/wrongbook.html">错题本</a>，有空回去看看那一课。' : '前面学的都还记得，开始今天的新内容吧。'}`;
  drawAll();
}
if ($('#warmq')) $('#warmq').addEventListener('click', e => { const b = e.target.closest('.opt'); if (!b) return; const i = +b.dataset.w; if (warmAns[i] != null) return; warmAns[i] = +b.dataset.o; store.set('warm', warmAns); if (warmAns[i] !== W[i][2]) recordWrong('warm', i, W[i]); drawWarm(); });

/* ---------- 测验 ---------- */
const Q = L.Q || [];
let answers = store.get('answers', {});
const qScore = () => Object.entries(answers).filter(([i, a]) => Q[i] && Q[i][2] === a).length;
function drawQuiz() {
  if (!$('#qs')) return;
  $('#qs').innerHTML = Q.map((q, i) => { const a = answers[i]; return `<div class="qq"><div class="t">${i + 1}. ${esc(q[0])}</div>${q[1].map((o, j) => `<button class="opt ${a != null && j === q[2] ? 'right' : ''} ${a === j && j !== q[2] ? 'wrong' : ''}" data-q="${i}" data-o="${j}">${esc(o)}</button>`).join('')}${a != null ? `<div class="why"><b style="color:${a === q[2] ? 'var(--ok)' : 'var(--bad)'}">${a === q[2] ? '答对了。' : '不对。'}</b>${esc(q[3])}</div>` : ''}</div>`; }).join('');
  $('#sc').textContent = `${qScore()} / ${Q.length}`; $('#ans').textContent = Object.keys(answers).length;
  drawAll();
}
if ($('#qs')) {
  $('#qs').addEventListener('click', e => { const b = e.target.closest('.opt'); if (!b) return; const i = +b.dataset.q; if (answers[i] != null) return; answers[i] = +b.dataset.o; store.set('answers', answers); if (answers[i] !== Q[i][2]) recordWrong('quiz', i, Q[i]); drawQuiz(); });
  $('#resetQ').addEventListener('click', () => { answers = {}; store.set('answers', answers); drawQuiz(); });
}

/* ---------- 小作品 ---------- */
const P = L.P;
let projOk = store.get('projOk', false);
if (P && $('#proj')) {
  $('#proj').innerHTML = `<div class="psteps">${P.steps.map((s, i) => `<details><summary>第 ${i + 1} 步：${esc(s[0])}</summary><div class="pb">${esc(s[1])}</div></details>`).join('')}</div><ul class="req" id="req">${P.req.map((r, i) => `<li data-r="${i}">${esc(r[0])}</li>`).join('')}</ul><div class="box" data-pe="1"></div><div class="acts" style="border:0;padding:0"><button class="run" id="pchk">检查作品</button></div><div class="res" id="pres"></div>`;
  const ta = makeEditor($('[data-pe]'), 'project', { t: P.t || '小作品（从空白开始）', c: P.c || '// 在这里写你的程序\n' });
  let seq = 0;
  const check = async (silent) => {
    const my = ++seq;
    if (!silent) { $('#pres').className = 'res'; $('#pres').textContent = '检查中…'; }
    const code = ta.value, r = await run(code);
    const st = [];
    for (const [, fn] of P.req) { let ok = false; try { ok = !!(await fn({ code, r, run: (ov, want) => run(code, { overrides: ov, want }) })); } catch (e) {} st.push(ok); }
    if (my !== seq) return;
    document.querySelectorAll('#req li').forEach((li, i) => li.classList.toggle('ok', st[i]));
    projOk = st.every(Boolean); store.set('projOk', projOk);
    if (silent) { drawAll(); return; }
    $('#pres').className = 'res ' + (projOk ? 'ok' : 'no');
    $('#pres').textContent = projOk ? '✓ 小作品完成！' : `还差 ${st.filter(x => !x).length} 条要求。没打勾的那几条再看看，卡住就展开上面的分步引导。`;
    drawAll();
  };
  $('#pchk').addEventListener('click', () => check(false));
  check(true);
}

/* ---------- 进度 ---------- */
let done = store.get('done', {});
document.querySelectorAll('[data-done]').forEach(c => { c.checked = !!done[c.dataset.done]; c.addEventListener('change', () => { done[c.dataset.done] = c.checked; store.set('done', done); drawAll(); }); });
const secs = [...document.querySelectorAll('section[data-nav]')];
function drawAll() {
  const exOk = coreEx().every(([e, i]) => passed.has('ex' + i));
  const qOk = qScore() >= (L.passQuiz || Math.ceil(Q.length * 0.75));
  const pOk = !P || projOk;
  const complete = exOk && qOk && pOk;
  store.set('complete', complete);
  const st = sec => {
    if (sec.id === 'plan') return true;
    if (sec.querySelector('#warmq')) return Object.keys(warmAns).length >= W.length;
    if (sec.querySelector('#exs')) return exOk;
    if (sec.querySelector('#qs')) return qOk;
    if (sec.querySelector('#proj')) return pOk;
    const c = sec.querySelector('[data-done]'); return c ? !!done[c.dataset.done] : false;
  };
  const n = secs.filter(st).length;
  if ($('#nav')) $('#nav').innerHTML = secs.map(s => `<a href="#${s.id}" class="${st(s) ? 'done' : ''}">${esc(s.dataset.nav)}</a>`).join('') + `<span class="prog">完成 ${n} / ${secs.length}</span>`;
  if ($('#donebox')) {
    $('#donebox').className = 'donebox' + (complete ? ' ok' : '');
    $('#donebox').innerHTML = complete ? `<b style="font-size:20px">这一课完成了。</b><br>${esc(L.doneMsg || '休息一下，明天继续下一课。')}` : `<b>完成这一课需要：</b><br>练习（不含挑战题）全部通过 ${exOk ? '✓' : ''}<br>测验答对至少 ${L.passQuiz || Math.ceil(Q.length * 0.75)} 题：现在 ${qScore()} 题 ${qOk ? '✓' : ''}<br>${P ? `小作品所有要求打勾 ${pOk ? '✓' : ''}` : ''}`;
  }
}
drawEx(); drawQuiz(); drawWarm(); drawAll();
window.__course = { run };
}

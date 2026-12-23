/**
 * 顶部统计区（hero）改版方案对比台
 *
 * 为什么单独写：通用预览工具链在本机已不存在，而这四个 hero 是**自包含**的
 * （只需几个数字），没必要为它重建 21 页 fixture。这里把「现状 + 3 个变体」
 * 放在**同一份数据**下渲染，气质差异才比得出来。
 *
 * 现状那一列**用的是各页面真实的 wxss 与真实的类名**（不是手抄的近似值）——
 * 否则这张对比图就成了示意图，他选完、实现出来对不上，等于又骗一轮。
 * 各页面 wxss 用 scopeCss() 加了前缀隔离（practice 和 me 都有 .hero，会互相污染）。
 */
const fs = require('fs');
const path = require('path');

const MP = path.join(__dirname, '..', 'miniprogram');
const OUT = path.join(__dirname, '..', '.workbuddy', 'preview');
const W = 375;
const RPX = W / 750;

if (!global.wx) global.wx = {};
global.wx.arrayBufferToBase64 = (b) => Buffer.from(b).toString('base64');

const NAVH = 84;   // 给自定义导航栏留出的高度（真机上是胶囊那一段）

function load(file) {
  return fs.readFileSync(path.join(MP, file), 'utf8')
    .replace(/(-?\d*\.?\d+)rpx/g, (_, n) => (Number(n) * RPX).toFixed(3) + 'px')
    .replace(/(^|\n)(\s*)page(\s*\{)/g, '$1$2.mp-frame$3')
    .replace(/100vh/g, '812px');
}

/** 把一份 wxss 的每条规则的�F选择器加上作用域前缀（剥注释 —— 注释里的花括号会切碎规则） */
function scopeCss(css, cls) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let out = '';
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i);
    if (open < 0) { out += css.slice(i); break; }
    const sel = css.slice(i, open).trim();
    let depth = 1;
    let j = open + 1;
    while (j < css.length && depth > 0) {
      if (css[j] === '{') depth++;
      else if (css[j] === '}') depth--;
      j++;
    }
    const body = css.slice(open + 1, j - 1);
    if (/^@keyframes/.test(sel)) {
      out += sel + '{' + body + '}';                     // keyframes 里的 0% 不能加前缀
    } else if (/^@media/.test(sel)) {
      out += sel + '{' + scopeCss(body, cls) + '}';
    } else if (!sel) {
      out += body;
    } else {
      out += sel.split(',').map((s) => cls + ' ' + s.trim()).join(',') + '{' + body + '}';
    }
    i = j;
  }
  return out;
}

const APP_CSS = load('app.wxss');
const PAGE_CSS = ['course', 'practice', 'me']
  .map((p) => scopeCss(load('pages/' + p + '/index.wxss'), '.pg-' + p))
  .join('\n');

// ---------------------------------------------------------------- 同一份数据
const D = {
  course: { pct: 30, done: 12, total: 40, say: '把这一节学完，第二章就过半了', meta: '上次：第三章 时态与语态' },
  practice: { label: '继续上次', title: '时态选择 · 第 3 组', sub: '还剩 8 题 · 上次做到第 12 题', act: '继续' },
  me: { nick: '小江同学', lv: 7, sig: '每天进步一点点', exp: 320, need: 500, today: 40 },
};

const wrap = (pg, inner) => `<div class="mp-frame"><div class="${pg}">${inner}</div></div>`;

// ---------------------------------------------------------------- 现状（真实结构 + 真实类名）
const NOW = {
  course: wrap('pg-course', `
    <div class="c-hero">
      <div class="c-hero-glow-a"></div><div class="c-hero-glow-b"></div>
      <div class="c-hero-inner">
        <div class="c-ring">
          <div class="c-ring-disc" style="background: conic-gradient(#ffffff ${D.course.pct}%, rgba(255,255,255,.24) 0);"></div>
          <div class="c-ring-num"><span class="c-rs-num">${D.course.pct}</span><span class="c-rs-pct">%</span></div>
        </div>
        <div class="c-hero-txt">
          <div class="c-hero-lbl">已学小节</div>
          <div class="c-hero-big"><span class="c-hero-num">${D.course.done}</span><span class="c-hero-unit">/ ${D.course.total} 节</span></div>
          <div class="c-hero-say">${D.course.say}</div>
          <div class="c-hero-meta">${D.course.meta}</div>
        </div>
      </div>
    </div>`),
  practice: wrap('pg-practice', `
    <div class="hero">
      <div class="hero-glow-a"></div><div class="hero-glow-b"></div>
      <div class="hero-body">
        <div class="hero-label">${D.practice.label}</div>
        <div class="hero-title">${D.practice.title}</div>
        <div class="hero-sub">${D.practice.sub}</div>
        <div class="hero-act"><span>${D.practice.act}</span><div class="hero-go"></div></div>
      </div>
    </div>`),
  me: wrap('pg-me', `
    <div class="hero">
      <div class="hero-glow-a"></div><div class="hero-glow-b"></div>
      <div class="hero-body">
        <div class="hero-top">
          <div class="hero-ava">江</div>
          <div class="hero-info">
            <div class="hero-name"><span class="hero-nick">${D.me.nick}</span><span class="hero-lv">Lv.${D.me.lv}</span></div>
            <div class="hero-sig">${D.me.sig}</div>
          </div>
          <div class="hero-go"></div>
        </div>
        <div class="hero-exp">
          <div class="hero-exp-row"><span class="hero-exp-k">经验</span><span class="hero-exp-v">${D.me.exp} / ${D.me.need}</span><span class="hero-today">今日 +${D.me.today}</span></div>
          <div class="hero-bar"><div class="hero-bar-fill" style="width:${(D.me.exp / D.me.need * 100).toFixed(0)}%"></div></div>
        </div>
      </div>
    </div>`),
};

// ---------------------------------------------------------------- 三个变体

/** A · 收敛：保留深色主角，但删掉假光、阴影中性化、圆环换横条、数字降级 */
const A = {
  course: wrap('pg-course', `
    <div class="vA-card">
      <div class="vA-top"><span class="vA-k">已学小节</span><span class="vA-v">${D.course.done} / ${D.course.total}</span></div>
      <div class="vA-say">${D.course.say}</div>
      <div class="vA-track"><div class="vA-fill" style="width:${D.course.pct}%"></div></div>
      <div class="vA-meta">${D.course.meta}</div>
    </div>`),
  practice: wrap('pg-practice', `
    <div class="vA-card">
      <div class="vA-k">${D.practice.label}</div>
      <div class="vA-title">${D.practice.title}</div>
      <div class="vA-sub">${D.practice.sub}</div>
      <div class="vA-act">继续学习</div>
    </div>`),
  me: wrap('pg-me', `
    <div class="vA-card">
      <div class="vA-top">
        <div class="vA-ava">江</div>
        <div class="vA-grow"><div class="vA-name">${D.me.nick}<span class="vA-lv">Lv.${D.me.lv}</span></div><div class="vA-sig">${D.me.sig}</div></div>
      </div>
      <div class="vA-track"><div class="vA-fill" style="width:${(D.me.exp / D.me.need * 100).toFixed(0)}%"></div></div>
      <div class="vA-meta">经验 ${D.me.exp} / ${D.me.need} · 今日 +${D.me.today}</div>
    </div>`),
};

/** B · 轻量：不再是深色卡，改成跟下面卡片同族的浅色玻璃，统计退后一位 */
const B = {
  course: wrap('pg-course', `
    <div class="vB-card">
      <div class="vB-spine"><div class="vB-spine-fill" style="height:${D.course.pct}%"></div></div>
      <div class="vB-body">
        <div class="vB-row"><span class="vB-k">已学小节</span><span class="vB-num">${D.course.done}<span class="vB-unit">/ ${D.course.total}</span></span></div>
        <div class="vB-say">${D.course.say}</div>
        <div class="vB-meta">${D.course.meta}</div>
      </div>
    </div>`),
  practice: wrap('pg-practice', `
    <div class="vB-card">
      <div class="vB-spine vB-spine-full"></div>
      <div class="vB-body">
        <div class="vB-k">${D.practice.label}</div>
        <div class="vB-title">${D.practice.title}</div>
        <div class="vB-meta">${D.practice.sub}</div>
      </div>
      <div class="vB-act">继续</div>
    </div>`),
  me: wrap('pg-me', `
    <div class="vB-card">
      <div class="vB-body">
        <div class="vB-top">
          <div class="vB-ava">江</div>
          <div><div class="vB-name">${D.me.nick}<span class="vB-lv">Lv.${D.me.lv}</span></div><div class="vB-meta">${D.me.sig}</div></div>
        </div>
        <div class="vB-track"><div class="vB-fill" style="width:${(D.me.exp / D.me.need * 100).toFixed(0)}%"></div></div>
        <div class="vB-meta">经验 ${D.me.exp} / ${D.me.need} · 今日 +${D.me.today}</div>
      </div>
    </div>`),
};

/** C · 数据条：连卡片都不要了，一行数字 + 一条细线，把"块"这件事去掉 */
const C = {
  course: wrap('pg-course', `
    <div class="vC-bar">
      <div class="vC-line">
        <span class="vC-k">已学小节</span>
        <span class="vC-grow"></span>
        <span class="vC-num">${D.course.done}</span><span class="vC-unit">/ ${D.course.total}</span>
        <span class="vC-pct">${D.course.pct}%</span>
      </div>
      <div class="vC-track"><div class="vC-fill" style="width:${D.course.pct}%"></div></div>
      <div class="vC-meta">${D.course.say}</div>
    </div>`),
  practice: wrap('pg-practice', `
    <div class="vC-bar">
      <div class="vC-line">
        <span class="vC-k">${D.practice.label}</span>
        <span class="vC-grow"></span>
        <span class="vC-go">继续 ›</span>
      </div>
      <div class="vC-title">${D.practice.title}</div>
      <div class="vC-meta">${D.practice.sub}</div>
    </div>`),
  me: wrap('pg-me', `
    <div class="vC-bar">
      <div class="vC-line">
        <div class="vC-ava">江</div>
        <span class="vC-num">${D.me.nick}</span>
        <span class="vC-unit">Lv.${D.me.lv}</span>
        <span class="vC-grow"></span>
        <span class="vC-go">编辑 ›</span>
      </div>
      <div class="vC-track"><div class="vC-fill" style="width:${(D.me.exp / D.me.need * 100).toFixed(0)}%"></div></div>
      <div class="vC-meta">经验 ${D.me.exp} / ${D.me.need} · 今日 +${D.me.today}</div>
    </div>`),
};

// ---------------------------------------------------------------- 变体样式
const V_CSS = `
.pg-course, .pg-practice, .pg-me { position: relative; box-sizing: border-box; min-height: 812px; padding: ${NAVH + 14}px 14px 30px; overflow: hidden; }
.pg-course { background: var(--bg-glass, #eef5fa); }
.pg-practice { background: var(--bg-glass, #eef5fa); }
.pg-me { background: var(--bg-glass, #eef5fa); }

/* ---- A · 收敛：深色卡保留，但只留"一块有分量的色"，不留假光 ---- */
.vA-card { position: relative; overflow: hidden; padding: 16px 15px; border-radius: 16px; margin-bottom: 12px;
  background: linear-gradient(135deg, var(--brand-deep, #2563eb), var(--brand, #3b82f6) 78%);
  box-shadow: 0 5px 14px -8px rgba(15, 23, 42, 0.30);
  color: #fff; }
.vA-top { display: flex; flex-direction: row; align-items: baseline; }
.vA-k { font-size: 13px; color: rgba(255,255,255,.72); }
.vA-grow { flex: 1; min-width: 0; }
.vA-v { margin-left: auto; font-size: 13px; color: rgba(255,255,255,.72); font-variant-numeric: tabular-nums; }
.vA-num { font-size: 30px; font-weight: 700; letter-spacing: -0.5px; }
.vA-say { margin-top: 6px; font-size: 13px; color: rgba(255,255,255,.86); }
.vA-title { margin-top: 2px; font-size: 19px; font-weight: 700; }
.vA-sub { margin-top: 4px; font-size: 13px; color: rgba(255,255,255,.72); }
.vA-track { margin-top: 12px; height: 4px; border-radius: 2px; background: rgba(255,255,255,.26); overflow: hidden; }
.vA-fill { height: 100%; border-radius: 2px; background: #fff; }
.vA-meta { margin-top: 8px; font-size: 12px; color: rgba(255,255,255,.62); }
.vA-act { margin-top: 12px; height: 32px; border-radius: 10px; background: rgba(255,255,255,.18);
  display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 600; }
.vA-ava { flex: none; width: 44px; height: 44px; border-radius: 14px; background: rgba(255,255,255,.18);
  display: flex; align-items: center; justify-content: center; font-size: 20px; font-weight: 700; }
.vA-name { font-size: 18px; font-weight: 700; }
.vA-lv { margin-left: 8px; padding: 1px 7px; border-radius: 99px; background: rgba(255,255,255,.20);
  font-size: 11px; font-weight: 600; vertical-align: 2px; }
.vA-sig { margin-top: 3px; font-size: 12px; color: rgba(255,255,255,.72); }

/* ---- B · 轻量：跟下面的卡片同族的浅色玻璃，统计退后一位 ---- */
.vB-card { position: relative; display: flex; flex-direction: row; align-items: stretch; overflow: hidden;
  padding: 14px 15px 14px 0; margin-bottom: 12px; border-radius: 16px;
  border: 1px solid rgba(255,255,255,.86);
  background: linear-gradient(150deg, rgba(255,255,255,.72), rgba(255,255,255,.46));
  box-shadow: 0 8px 20px -10px rgba(37,99,235,.18);
  color: var(--ink, #0f172a); }
.vB-spine { flex: none; width: 4px; margin-left: 14px; border-radius: 2px; background: rgba(var(--brand-rgb, 59,130,246), .18); overflow: hidden; }
.vB-spine-full { align-self: stretch; }
.vB-spine-fill { width: 100%; border-radius: 2px; background: var(--brand, #3b82f6); }
.vB-body { flex: 1; min-width: 0; margin-left: 12px; }
.vB-row { display: flex; flex-direction: row; align-items: baseline; }
.vB-k { font-size: 13px; color: var(--ink-3, #64748b); }
.vB-num { margin-left: auto; font-size: 26px; font-weight: 700; color: var(--brand-deep, #2563eb); letter-spacing: -0.5px; }
.vB-unit { margin-left: 2px; font-size: 12px; font-weight: 500; color: var(--ink-4, #94a3b8); }
.vB-say { margin-top: 4px; font-size: 13px; color: var(--ink-2, #334155); }
.vB-meta { margin-top: 4px; font-size: 12px; color: var(--ink-4, #94a3b8); }
.vB-title { margin-top: 2px; font-size: 17px; font-weight: 600; }
.vB-top { display: flex; flex-direction: row; align-items: center; }
.vB-ava { flex: none; width: 40px; height: 40px; border-radius: 13px; margin-right: 10px;
  background: var(--brand-soft, #dbeafe); color: var(--brand-deep, #2563eb);
  display: flex; align-items: center; justify-content: center; font-size: 18px; font-weight: 700; }
.vB-name { font-size: 17px; font-weight: 700; }
.vB-lv { margin-left: 8px; padding: 1px 7px; border-radius: 99px; background: var(--brand-soft, #dbeafe);
  color: var(--brand-deep, #2563eb); font-size: 11px; font-weight: 600; vertical-align: 2px; }
.vB-track { margin-top: 12px; height: 5px; border-radius: 3px; background: rgba(var(--brand-rgb, 59,130,246), .14); overflow: hidden; }
.vB-fill { height: 100%; border-radius: 3px; background: var(--brand, #3b82f6); }
.vB-act { flex: none; align-self: center; margin-right: 15px; padding: 6px 14px; border-radius: 99px;
  background: var(--brand, #3b82f6); color: #fff; font-size: 13px; font-weight: 600; }

/* ---- C · 数据条：连卡都不要了 ---- */
.vC-bar { padding: 4px 2px 12px; margin-bottom: 12px; border-bottom: 1px solid rgba(15,23,42,.07); }
.vC-line { display: flex; flex-direction: row; align-items: baseline; }
.vC-k { font-size: 13px; color: var(--ink-3, #64748b); }
.vC-grow { flex: 1; min-width: 0; }
.vC-num { font-size: 22px; font-weight: 700; color: var(--ink, #0f172a); letter-spacing: -0.5px; }
.vC-unit { margin-left: 2px; font-size: 12px; color: var(--ink-4, #94a3b8); }
.vC-pct { margin-left: 10px; font-size: 13px; font-weight: 600; color: var(--brand-deep, #2563eb); font-variant-numeric: tabular-nums; }
.vC-go { font-size: 13px; font-weight: 600; color: var(--brand-deep, #2563eb); }
.vC-track { margin-top: 8px; height: 3px; border-radius: 2px; background: rgba(15,23,42,.08); overflow: hidden; }
.vC-fill { height: 100%; border-radius: 2px; background: var(--brand, #3b82f6); }
.vC-meta { margin-top: 7px; font-size: 12px; color: var(--ink-4, #94a3b8); }
.vC-title { margin-top: 5px; font-size: 17px; font-weight: 600; color: var(--ink, #0f172a); }
.vC-ava { flex: none; width: 34px; height: 34px; border-radius: 12px; margin-right: 10px;
  background: var(--brand-soft, #dbeafe); color: var(--brand-deep, #2563eb);
  display: flex; align-items: center; justify-content: center; font-size: 15px; font-weight: 700; }
`;

// ---------------------------------------------------------------- 组装
function board(title, set) {
  return `<div class="row">
  <div class="cap">${title}</div>
  <div class="board">
    <div class="col"><div class="sub">学习（课程）</div>${set.course}</div>
    <div class="col"><div class="sub">刷题</div>${set.practice}</div>
    <div class="col"><div class="sub">我的</div>${set.me}</div>
  </div>
</div>`;
}

const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  * { animation-duration: 0s !important; transition-duration: 0s !important; box-sizing: content-box; }
  html, body { margin: 0; background: #59616e; font-family: system-ui, -apple-system, 'PingFang SC', sans-serif; }
  body { padding: 18px; }
  .row { margin-bottom: 22px; }
  .cap { color: #fff; font-size: 15px; font-weight: 500; margin-bottom: 8px; }
  .board { display: flex; flex-direction: row; align-items: flex-start; gap: 16px; }
  .col { display: flex; flex-direction: column; gap: 6px; }
  .sub { color: #cfd6e2; font-size: 12px; }
  .mp-frame { position: relative; width: ${W}px; height: 340px; overflow: hidden; transform: translateZ(0); }
${APP_CSS}
${PAGE_CSS}
${V_CSS}
</style></head><body>
${board('① 现状（真实的 wxss 与结构）', NOW)}
${board('② 变体 A · 收敛：留深色主角，去掉两团假光与彩色大投影，环换横条', A)}
${board('③ 变体 B · 轻量：改成与下面卡片同族的浅色玻璃，统计退后一位', B)}
${board('④ 变体 C · 数据条：连卡片都不要，一行数字 + 一条细线', C)}
</body></html>`;

fs.mkdirSync(OUT, { recursive: true });
const file = path.join(OUT, 'hero-variants.html');
fs.writeFileSync(file, html, 'utf8');
console.log('written', file, html.length, 'bytes');
console.log('下一步：node scripts/shot.cjs .workbuddy/preview/hero-variants.html .workbuddy/preview/hero-variants.png 1240 1560');

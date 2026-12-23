/**
 * 顶部统计区（hero）落地后的渲染复核
 *
 * ⚠️ 与 preview-hero-variants.cjs 的区别，也是它存在的理由：
 *   那个脚本的变体列是**手写的 HTML**，用来比方案；
 *   这个脚本**直接读各页面真实的 WXML 片段**，用真实数据渲染 ——
 *   它是"实现完的样子"，不是"我以为会实现成的样子"。
 *   手抄的 markup 一旦跟 wxml 漂了（少一个类名、多一层 div），
 *   复核就等于没做，而且看不出来。
 *
 * 做法：把 WXML 当极简 XML 扫一遍，做四件事：
 *   view→div / text→span / image→img / block 只留子节点；
 *   {{ }} 用 new Function 按名字求值；
 *   wx:if / wx:else 求值决定要不要渲染；
 *   class/style 里的 {{ }} 也要求值（否则类名会带出花括号，样式一条都不命中）。
 */
const fs = require('fs');
const path = require('path');

const MP = path.join(__dirname, '..', 'miniprogram');
const OUT = path.join(__dirname, '..', '.workbuddy', 'preview');
const W = 375;
const RPX = W / 750;
const NAVH = 84;

if (!global.wx) global.wx = {};
global.wx.arrayBufferToBase64 = (b) => Buffer.from(b).toString('base64');
const ICONS = require(path.join(MP, 'utils', 'icons.js'));

// ---------------------------------------------------------------- 数据（与真机同一批字段名）
const DATA = {
  course: {
    percent: 30, doneSections: 12, totalSections: 40,
    heroSay: '把这一节学完，第二章就过半了', heroMeta: '上次：第三章 时态与语态',
  },
  tasks: { percent: 40, doneText: '2 / 5', summary: '今天还有 3 件事', saving: false },
  practice: {
    hero: { label: '继续上次', title: '时态选择 · 第 3 组', sub: '还剩 8 题 · 上次做到第 12 题', act: '继续' },
  },
  me: {
    avatarUrl: '', avatarText: '江', nick: '小江同学', sig: '每天进步一点点',
    exp: { level: 7, exp: 320, expNeed: 500, todayGained: 40 },
    icArrowSoft: ICONS.icon('chevronRight', '#94a3b8', 18, 2.2),
  },
};

// ---------------------------------------------------------------- 取值 + WXML→HTML
// 转写器已抽到 scripts/lib/wxml2html.cjs（两个渲染台共用一份，改一处即可）——
// 那边补了 wx:for 支持，并修掉了「循环项自身的开闭标签没产出」的 bug。
const { evalExpr, interpolate, wxmlToHtml } = require('./lib/wxml2html.cjs');

// ---------------------------------------------------------------- 段落抽取（与改版脚本同一批锚点）
const BLOCKS = {
  course: ['<!-- ============ 概览卡', '<!-- ============ 搜索框（页面级玻璃覆盖'],
  tasks: ['<!-- ============ 概览卡', '<!-- ============ 添加：凹槽玻璃'],
  practice: ['<!-- ============ 主角：接着上次做', '<!-- ============ 错题本：琥珀玻璃'],
  me: ['<!-- ============ 资料卡：浅色玻璃', '<!-- ============ 四项数据：浅色玻璃'],
};

function load(file) {
  return fs.readFileSync(path.join(MP, file), 'utf8')
    .replace(/(-?\d*\.?\d+)rpx/g, (_, n) => (Number(n) * RPX).toFixed(3) + 'px')
    .replace(/(^|\n)(\s*)page(\s*\{)/g, '$1$2.mp-frame$3')
    .replace(/100vh/g, '812px');
}

function scopeCss(css, cls) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let out = '', i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i);
    if (open < 0) { out += css.slice(i); break; }
    const sel = css.slice(i, open).trim();
    let depth = 1, j = open + 1;
    while (j < css.length && depth > 0) { if (css[j] === '{') depth++; else if (css[j] === '}') depth--; j++; }
    const bodyCss = css.slice(open + 1, j - 1);
    if (/^@keyframes/.test(sel)) out += sel + '{' + bodyCss + '}';
    else if (/^@media/.test(sel)) out += sel + '{' + scopeCss(bodyCss, cls) + '}';
    else if (!sel) out += bodyCss;
    else out += sel.split(',').map((s) => cls + ' ' + s.trim()).join(',') + '{' + bodyCss + '}';
    i = j;
  }
  return out;
}

const pages = ['course', 'practice', 'tasks', 'me'];
let classMismatch = [];
const condHidden = [];   // 落在 wx:if 分支里、本轮数据没走到的类名（预期不渲染）

function frame(pg) {
  const wxml = fs.readFileSync(path.join(MP, 'pages', pg, 'index.wxml'), 'utf8');
  const [a, b] = BLOCKS[pg];
  const s = wxml.indexOf(a);
  const e = wxml.indexOf(b, s + 1);
  if (s < 0 || e < 0) throw new Error(pg + '：wxml 锚点没命中');
  const block = wxml.slice(s, e);

  // 交叉核对：wxml 里用到的类名 vs 渲染出的 HTML 里的类名（少一个就说明转写器漏了）
  // ⚠️ 只能用 (?<![\w-])class= —— 否则 hover-class="hero-tap" 也会被匹配进来，
  //    而 hover-class 在预览器里根本不渲染，会变成一条永远消不掉的假报警。（踩过）
  const inWxml = new Set((block.match(/(?<![\w-])class="([^"]*)"/g) || [])
    .map((x) => interpolate(x.replace(/^[^"]*"/, "").slice(0, -1), DATA[pg])).join(' ').split(/\s+/).filter(Boolean));
  const html = wxmlToHtml(block, DATA[pg]);
  const inHtml = new Set((html.match(/(?<![\w-])class="([^"]*)"/g) || []).map((x) => x.slice(7, -1)).join(' ').split(/\s+/).filter(Boolean));
  for (const c of inWxml) {
    if (inHtml.has(c)) continue;
    // 只出现在 wx:if 分支里的类名，本轮数据没走那个分支 → 没渲染是**预期**，不算漏。
    // 这条区分很重要：否则每次都报一批假失败，真问题会被淹掉。
    const re = new RegExp('class="[^"]*\\b' + c + '\\b[^"]*"[^>]*wx:if');
    if (re.test(block)) { condHidden.push(pg + ' · ' + c); continue; }
    classMismatch.push(pg + ' 漏了类名：' + c);
  }

  return `<div class="mp-frame"><div class="pg-${pg}">${html}</div></div>`;
}

const APP_CSS = load('app.wxss');
const PAGES_CSS = pages.map((p) => scopeCss(load('pages/' + p + '/index.wxss'), '.pg-' + p)).join('\n');

const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  * { animation-duration: 0s !important; transition-duration: 0s !important; }
  html, body { margin: 0; background: #59616e; font-family: system-ui, -apple-system, 'PingFang SC', sans-serif; }
  body { padding: 18px; }
  .board { display: flex; flex-direction: row; align-items: flex-start; gap: 16px; }
  .col { display: flex; flex-direction: column; gap: 6px; }
  .cap { color: #fff; font-size: 15px; font-weight: 500; margin: 0 0 8px; }
  .sub { color: #cfd6e2; font-size: 12px; }
  .mp-frame { position: relative; width: ${W}px; height: 300px; overflow: hidden; transform: translateZ(0); }
  .pg-course, .pg-practice, .pg-tasks, .pg-me { position: relative; box-sizing: border-box; min-height: 300px; padding: ${NAVH}px 14px 20px; }
  .pg-course, .pg-practice, .pg-tasks, .pg-me { background: var(--bg-glass, #eef5fa); }
${APP_CSS}
${PAGES_CSS}
</style></head><body>
<p class="cap">顶部统计区 · 变体 B 落地后（**用各页面真实的 wxml 片段 + 真实 wxss 渲染**）</p>
<div class="board">
  <div class="col"><div class="sub">学习 course</div>${frame('course')}</div>
  <div class="col"><div class="sub">刷题 practice</div>${frame('practice')}</div>
  <div class="col"><div class="sub">任务 tasks</div>${frame('tasks')}</div>
  <div class="col"><div class="sub">我的 me（头像用文字版）</div>${frame('me')}</div>
</div>
</body></html>`;

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'hero-final.html'), html, 'utf8');
console.log('written .workbuddy/preview/hero-final.html', html.length, 'bytes');
if (classMismatch.length) {
  console.log('✗ 类名交叉核对不通过：');
  classMismatch.forEach((c) => console.log('   ' + c));
} else {
  console.log('✓ 类名交叉核对通过（wxml 里的类名全部出现在渲染结果里）');
}
if (condHidden.length) {
  console.log('· 落在 wx:if 分支里、本轮数据没渲染（预期）：' + condHidden.join('、'));
}
console.log('下一步：node scripts/shot.cjs .workbuddy/preview/hero-final.html .workbuddy/preview/hero-final.png 1560 620');

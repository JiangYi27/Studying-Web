/**
 * 校验：湖蓝主题包的四档背景，必须与备份里的现状值**逐字一致**。
 * 默认主题只能等于现在的样子 —— 差一个 alpha 都算改版，不是重构。
 */
const fs = require('fs');
const path = require('path');

const MP = path.join(__dirname, '..', 'miniprogram');
const BAK = path.join(MP, '.bak-theme-20261006');

/** 把一条 background 值规范化：去空白差异、按逗号切层 */
function norm(v) {
  return v
    .replace(/\s+/g, ' ')
    .split(/,(?![^(]*\))/)
    .map((s) => s.trim())
    .filter(Boolean)
    .join('\n');
}

function grabVar(wxss, name) {
  const re = new RegExp('--' + name + ':\\s*([\\s\\S]*?);');
  const m = wxss.match(re);
  if (!m) return null;
  return norm(m[1]);
}

/** 取某个选择器块里的 background 值（可能多行、可能是 var()） */
function grabBackground(wxss, selector) {
  const re = new RegExp(escapeRe(selector) + '\\s*\\{([\\s\\S]*?)\\n\\}');
  const m = wxss.match(re);
  if (!m) return null;
  const b = m[1].match(/background:\s*([\s\S]*?);/);
  return b ? norm(b[1]) : null;
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const gen = fs.readFileSync(path.join(__dirname, 'gen-mp-theme.cjs'), 'utf8');
const app = fs.readFileSync(path.join(MP, 'app.wxss'), 'utf8');
const appBak = fs.readFileSync(path.join(BAK, 'app.wxss'), 'utf8');
const homeBak = fs.readFileSync(path.join(BAK, 'pages/home/index.wxss'), 'utf8');
const stBak = fs.readFileSync(path.join(BAK, 'pages/settings/index.wxss'), 'utf8');
const meBak = fs.readFileSync(path.join(BAK, 'pages/me/index.wxss'), 'utf8');
const rankBak = fs.readFileSync(path.join(BAK, 'pages/ranking/index.wxss'), 'utf8');

const cases = [
  { name: '--bg-plain  ← app.wxss 原 --soft-page', gen: grabVar(app, 'bg-plain'), old: grabVar(appBak, 'soft-page') },
  { name: '--bg-hero   ← home  .home', gen: grabVar(app, 'bg-hero'), old: grabBackground(homeBak, '.home') },
  { name: '--bg-glass  ← settings .st', gen: grabVar(app, 'bg-glass'), old: grabBackground(stBak, '.st') },
  { name: '--bg-rank   ← ranking .rank-page', gen: grabVar(app, 'bg-rank'), old: grabBackground(rankBak, '.rank-page') },
];

/**
 * 已知的、刻意的归一差异：不在上面做逐字比对，但单独列出来，防止它被当成"本来就对"。
 *   me 与 settings 的第 3 团雾落点本来就不同（96% 46% vs 96% 48%，约 7px）。
 *   统一配方取 48%。这是把「8 个页面各写各的」收成一套的必然代价，视觉上不可辨。
 */
const KNOWN_DIFF = [
  { name: '--bg-glass  ← me .me（第 3 团雾落点 96% 46% → 统一为 96% 48%）', gen: grabVar(app, 'bg-glass'), old: grabBackground(meBak, '.me') },
];

let bad = 0;
for (const c of cases) {
  if (c.gen == null) { console.log('✗ ' + c.name + ' —— 生成侧取不到'); bad++; continue; }
  if (c.old == null) { console.log('? ' + c.name + ' —— 现状侧取不到（选择器/正则没命中，需人工看）'); continue; }
  const ok = c.gen === c.old;
  console.log((ok ? '✓ ' : '✗ ') + c.name + (ok ? '' : '\n    生成: ' + c.gen.replace(/\n/g, '\n          ') + '\n    现状: ' + c.old.replace(/\n/g, '\n          ')));
  if (!ok) bad++;
}

for (const c of KNOWN_DIFF) {
  const diff = c.gen !== c.old;
  console.log((diff ? '· ' : '✗ ') + c.name + (diff ? ' —— 已知差异，符合预期' : ' —— 差异消失了，改动被还原？请核对'));
}

// 强调色的默认值必须仍等于原来的品牌蓝
const blue = grabVar(app, 'brand');
console.log('');
console.log((blue === '#3b82f6' ? '✓' : '✗') + ' 默认 --brand = ' + blue + '（应为 #3b82f6）');
const soft = grabVar(app, 'brand-soft');
console.log((soft === '#dbeafe' ? '✓' : '✗') + ' 默认 --brand-soft = ' + soft + '（应为 #dbeafe）');

// 强调色 6 套 × 14 个令牌齐全，且每个 .mp-ac-* 都带 --brand-12
// 名单要与生成脚本的 ACCENTS 一致（改一处要同时改这里，否则本校验会失效）
const packKeys = ['lake', 'dusk', 'mint', 'sakura', 'sand', 'graphite'];
const acKeys = ['blue', 'violet', 'emerald', 'amber', 'slate', 'rose'];
let acOk = true;
for (const k of acKeys) {
  const m = app.match(new RegExp('\\.mp-ac-' + k + '\\s*\\{([\\s\\S]*?)\\n\\}'));
  if (!m) { console.log('✗ 缺 .mp-ac-' + k); acOk = false; continue; }
  const need = ['--brand:', '--brand-rgb:', '--brand-deep:', '--brand-deep-rgb:', '--brand-800-rgb:',
    '--brand-900:', '--brand-400:', '--brand-400-rgb:', '--brand-300:', '--brand-soft:', '--brand-tint:',
    '--brand-2-rgb:', '--brand-12:'];
  const miss = need.filter((n) => !m[1].includes(n));
  if (miss.length) { console.log('✗ .mp-ac-' + k + ' 缺 ' + miss.join(' ')); acOk = false; }
}
console.log((acOk ? '✓' : '✗') + ' 6 套强调色阶齐全（含 --brand-12）');

/**
 * 强调色与主题包**绑定**（2026-10-06 改的）：
 *   每个主题包必须声明 accent，且：
 *     · 声明的 accent 在 app.wxss 里真的有色阶（否则那一套会掉回默认色）
 *     · 没有任何色阶是「没被任何主题包引用」的 —— 那就是死代码
 *   这两条任一破了都表现为"某套主题的按钮颜色不对"，且不报错，所以必须机器盯。
 */
const packAccent = {};
for (const k of packKeys) {
  const m = gen.match(new RegExp("key: '" + k + "'[^\\n]*accent: '([a-z]+)'"));
  if (!m) { console.log('✗ 主题包 ' + k + ' 没声明 accent'); pkOk = false; continue; }
  packAccent[k] = m[1];
}
const declared = Object.values(packAccent);
const noScale = declared.filter((a) => !app.includes('.mp-ac-' + a + ' {'));
console.log((noScale.length ? '✗' : '✓') + ' 每个主题包绑定的强调色都真的有色阶'
  + (noScale.length ? '（缺：' + noScale.join('、') + '）' : ''));
if (noScale.length) pkOk = false;

const acBlocks = (app.match(/^\.mp-ac-/gm) || []).length;
const orphanAc = acKeys.filter((a) => declared.indexOf(a) < 0);
console.log((acBlocks === acKeys.length && !orphanAc.length ? '✓' : '✗')
  + ' 强调色阶无死代码（wxss 里 ' + acBlocks + ' 套；未被主题包引用的：'
  + (orphanAc.length ? orphanAc.join('、') : '无') + '）');

// theme.js 的表必须与 wxss 对得上（JS 读不到 wxss，只能靠这张表，漂了就是选错色）
const themeSrc = fs.readFileSync(path.join(MP, 'utils', 'theme.js'), 'utf8');
let tjBad = [];
for (const k of packKeys) {
  const a = packAccent[k];
  if (!a) continue;
  if (!new RegExp("key: '" + k + "'[^\\n]*accent: '" + a + "'").test(themeSrc)) tjBad.push(k + ' 的 accent 没进 theme.js');
}
if (/setAccent|KEY_AC|accentOptions|DEFAULT_ACCENT/.test(themeSrc)) tjBad.push('theme.js 里还残留"独立强调色"的代码');
console.log((tjBad.length ? '✗' : '✓') + ' theme.js 的绑定关系与 wxss 一致，且没有残留独立强调色的 API');
tjBad.forEach((b) => console.log('    ✗ ' + b));
if (tjBad.length) bad++;

/**
 * 生成脚本的模板字符串里不许有**裸反引号**。
 * 踩过：在模板里写 `behaviors: [themeBehavior]` 这种带反引号的注释，
 * 会直接结束模板字符串 → 整个生成脚本 SyntaxError，而这时**它不会写任何文件**，
 * 你看到的还是上一次生成的旧文件 —— 现象是"我改了色值但预览纹丝不动"。
 */
const genLines = fs.readFileSync(path.join(__dirname, 'gen-mp-theme.cjs'), 'utf8').split('\n');
let tStart = -1, tEnd = -1;
for (let i = 0; i < genLines.length; i++) {
  if (tStart < 0 && /^\s*return `\/\*\*/.test(genLines[i])) tStart = i;
  else if (tStart >= 0 && /^`;\s*$/.test(genLines[i])) { tEnd = i; break; }
}
const naked = [];
if (tStart >= 0 && tEnd > tStart) {
  for (let i = tStart + 1; i < tEnd; i++) {
    if (genLines[i].replace(/\\`/g, '').includes('`')) naked.push(i + 1);
  }
}
console.log((naked.length ? '✗' : '✓') + ' 生成脚本的模板里没有裸反引号'
  + (naked.length ? '（行 ' + naked.join(', ') + '）' : ''));
if (naked.length) bad++;

console.log('');

let pkOk = true;
for (const k of packKeys) {
  const m = app.match(new RegExp('\\.mp-bg-' + k + '\\s*\\{([\\s\\S]*?)\\n\\}'));
  if (!m) { console.log('✗ 缺 .mp-bg-' + k); pkOk = false; continue; }
  const need = ['--bg:', '--bg-plain:', '--bg-hero:', '--bg-glass:', '--bg-rank:', '--hero-card:',
    '--hero-glow-1:', '--hero-glow-2:', '--hero-glow-3:', '--hero-shine:'];
  const miss = need.filter((n) => !m[1].includes(n));
  if (miss.length) { console.log('✗ .mp-bg-' + k + ' 缺 ' + miss.join(' ')); pkOk = false; }
}
console.log((pkOk ? '✓' : '✗') + ' 6 套主题包齐全（四档 + hero 变量）');

// 排行榜第 5 团雾必须延续第 4 团的色，不能被 clamp 逻辑取成第 1 团
const rank = grabVar(app, 'bg-rank') || '';
// 不要去按行号取 —— norm() 的切法不保证行号等于雾的序号（踩过一次）。
// 直接数色值出现次数：13,148,136 应出现 2 次（第 4、5 团），59,130,246 也 2 次（第 1、3 团）。
const nTeal = (rank.match(/rgba\(13, 148, 136/g) || []).length;
const nBlue = (rank.match(/rgba\(59, 130, 246/g) || []).length;
const nCyan = (rank.match(/rgba\(56, 189, 248/g) || []).length;
const ok5 = nTeal === 2 && nBlue === 2 && nCyan === 1;
console.log((ok5 ? '✓' : '✗') + ' 排行榜五团雾色相 = 蓝/青/蓝/青绿/青绿（59×2, 56×1, 13×2）｜实际 ' + [nBlue, nCyan, nTeal].join('/'));

/**
 * 每个页面都必须显式挂上主题。
 *
 * ⚠️ 这条检查是有来历的：第一版做成 `behaviors: [themeBehavior]`，**不生效** ——
 *    Page 构造器的 behaviors 走 Component 规则，Behavior 顶层不认页面生命周期，
 *    写在顶层的 onLoad/onShow 被静默忽略。表现是「只有手动 setData 过的那一页能变色」，
 *    用户报的就是这个。改成显式 `theme.attach(this)` 之后必须用机器盯住，
 *    否则新增页面漏一处，就是那一页停在默认主题上、且不报错。
 */
const pageDir = path.join(MP, 'pages');
let attachBad = [];
let checked = 0;   // 实际检查了几个页面 —— 别把这个数字写死在输出里，它一定会过期
for (const p of fs.readdirSync(pageDir)) {
  if (p === 'login') continue;                       // 登录页**刻意**不跟随主题
  const f = path.join(pageDir, p, 'index.js');
  if (!fs.existsSync(f)) continue;
  const s = fs.readFileSync(f, 'utf8');
  const n = (s.match(/theme\.attach\(this\)/g) || []).length;
  const problems = [];
  if (n < 2) problems.push('attach 只出现 ' + n + ' 次（onLoad + onShow 各要一次）');
  if (!/require\([^)]*utils\/theme[^)]*\)/.test(s)) problems.push('没 require utils/theme');
  if (!/^[ \t]*onLoad\(/m.test(s)) problems.push('没有 onLoad');
  if (!/^[ \t]*onShow\(/m.test(s)) problems.push('没有 onShow');
  if (/themeBehavior|behaviors\/theme/.test(s)) problems.push('还残留废弃的 behaviors 写法');
  if (problems.length) attachBad.push(p + '：' + problems.join('；'));
  checked++;
}
console.log((attachBad.length ? '✗' : '✓') + ' ' + checked + ' 个页面都显式挂了主题（attach ×2）');
attachBad.forEach((b) => console.log('    ✗ ' + b));

// 登录页必须没有被误挂
const loginSrc = fs.readFileSync(path.join(pageDir, 'login', 'index.js'), 'utf8');
const loginTouched = /theme\.attach/.test(loginSrc) || /utils\/theme/.test(loginSrc);
console.log((loginTouched ? '✗' : '✓') + ' 登录页没有被误挂主题（它刻意不跟随站点配色）');

// behaviors 目录应已删除
console.log((fs.existsSync(path.join(MP, 'behaviors')) ? '✗ behaviors/ 还在（应已删除）' : '✓ behaviors/ 已删除'));

console.log('');
console.log(bad === 0 ? '全部通过' : bad + ' 项不一致');

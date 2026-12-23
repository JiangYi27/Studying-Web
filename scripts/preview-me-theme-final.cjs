/**
 * 「我的」页 · 外观入口行落地后的复核（读真实 wxml 片段）
 *
 * 与 preview-me-theme.cjs 的区别：
 *   那个是**选形态**用的，HTML 是手写的（结构照着 wxml 抄，但终究是抄的）。
 *   这个是**落地后复核**用的 —— 直接读 pages/me/index.wxml 的真实片段，
 *   走 scripts/lib/wxml2html.cjs 转写，所以图 = 实现。
 *   另附一条「类名交叉核对」：wxml 里出现的类名必须都出现在渲染结果里
 *   （漏一个就说明转写或样式对不上，能在看图之前先报出来）。
 *
 * 两个 scope：湖蓝 / 紫暮 —— 确认那一行的主题名与预览方块跟着当前主题走。
 *
 * ⚠️ 测不出：导航栏/窗口底色、backdrop-filter、点击事件 —— 那些只有真机能验。
 */
const fs = require('fs');
const path = require('path');
const { wxmlToHtml, classesInWxml, classesInHtml } = require('./lib/wxml2html.cjs');

const MP = path.join(__dirname, '..', 'miniprogram');
const OUT = path.join(__dirname, '..', '.workbuddy', 'preview');
const W = 375;
const FRAME_H = 470;
const RPX = W / 750;

if (!global.wx) global.wx = {};
global.wx.arrayBufferToBase64 = (b) => Buffer.from(b).toString('base64');
const ICONS = require(path.join(MP, 'utils', 'icons.js'));
const THEME = require(path.join(MP, 'utils', 'theme.js'));
const ic = (n, c, s, w) => ICONS.icon(n, c, s, w);

function load(file) {
  return fs.readFileSync(path.join(MP, file), 'utf8')
    .replace(/(-?\d*\.?\d+)rpx/g, (_, n) => (Number(n) * RPX).toFixed(3) + 'px')
    .replace(/(^|\n)(\s*)page(\s*\{)/g, '$1$2.mp-frame$3')
    .replace(/100vh/g, FRAME_H + 'px');
}

// ---------------------------------------------------------------- 抽取真实片段
const ME = fs.readFileSync(path.join(MP, 'pages/me/index.wxml'), 'utf8');
const A1 = '<!-- ============ 更多：浅色玻璃';
const A2 = '<!-- 退出：与设置页';
const i1 = ME.indexOf(A1);
const i2 = ME.indexOf(A2);
if (i1 < 0 || i2 < 0 || i2 < i1) throw new Error('me 页锚点没命中（主题块 / 退出按钮之间）');
const BLOCK = ME.slice(i1, i2).trim();

// ---------------------------------------------------------------- 数据
const PACKS = THEME.packOptions();
const acOf = (k) => (PACKS.find((x) => x.key === k) || PACKS[0]).accent;

function scopeOf(packKey, name) {
  const hit = PACKS.find((x) => x.key === packKey) || PACKS[0];
  return {
    // 「外观」行右侧：当前主题名 + 预览方块（左半底色、右半按钮色）
    themeName: hit.name,
    themeDot: 'linear-gradient(90deg, ' + hit.sw[0] + ' 0% 50%, ' + hit.accentHex + ' 50% 100%)',
    disp: { days: 128, hours: 76.5, badges: 12, rank: 8 },
    badgeTotal: 24,
    wrongCount: 37,
    icArrow: ic('chevronRight', '#cbd5e1', 20, 2),
    icLinkDashboard: ic('dashboard', '#2563eb', 19, 2),
    icLinkWrong: ic('wrongbook', '#dc2626', 19, 2),
    icLinkBadge: ic('medal', '#0891b2', 19, 2),
    icLinkChat: ic('chat', '#475569', 19, 2),
    icLinkAppearance: ic('palette', '#7c3aed', 19, 2),
    _name: name,
  };
}

const CASES = [
  { pack: 'lake', cap: '① 默认「湖蓝」选中' },
  { pack: 'dusk', cap: '② 切到「紫暮」后（选中环跟着主题变紫）' },
];

// ---------------------------------------------------------------- 组装 + 核对
const results = [];
let problems = 0;

for (const c of CASES) {
  const scope = scopeOf(c.pack, c.cap);
  const html = wxmlToHtml(BLOCK, scope);

  const inWxml = classesInWxml(BLOCK, scope);
  const inHtml = classesInHtml(html);
  const missing = [...inWxml].filter((k) => !inHtml.has(k));
  // wx:if 分支里没走到的类名属预期（本区块目前没有，留个口子）
  if (missing.length) {
    problems++;
    console.log('✗ ' + c.cap + ' 少渲染了类名：' + missing.join('、'));
  }

  results.push({
    cap: c.cap,
    html: `<div class="mp-frame mp-bg-${c.pack} mp-ac-${acOf(c.pack)}">
      <div class="me"><div class="me-body">${html}</div></div>
    </div>`,
  });
}

console.log(problems === 0 ? '✓ 类名交叉核对通过（wxml 里的类名全部出现在渲染结果里）' : '');

const html = `<!doctype html>
<html><head><meta charset="utf-8"><style>
${load('app.wxss')}
${load('pages/me/index.wxss')}
body { margin: 0; padding: 24px; background: #eef1f6; font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; }
.board { display: flex; gap: 22px; align-items: flex-start; }
.col { width: ${W}px; }
.cap { margin-bottom: 10px; font-size: 13px; font-weight: 600; color: #334155; }
.mp-frame, .me { width: ${W}px; }
.me { height: auto; min-height: ${FRAME_H}px; overflow: hidden; border-radius: 22px; box-shadow: 0 10px 30px -12px rgba(15,23,42,.28); }
.me-body { overflow: hidden; }
</style></head><body>
<div class="board">
  ${results.map((r) => `<div class="col"><div class="cap">${r.cap}</div>${r.html}</div>`).join('')}
</div>
</body></html>`;

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'me-theme-final.html'), html, 'utf8');
console.log('已生成 .workbuddy/preview/me-theme-final.html');
console.log('下一步：node scripts/shot.cjs .workbuddy/preview/me-theme-final.html .workbuddy/preview/me-theme-final.png 880 520');

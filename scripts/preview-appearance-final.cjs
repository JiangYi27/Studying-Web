/**
 * 外观页（pages/appearance）的落地复核 —— 读真实 wxml 片段渲染
 *
 * 要验的四件事，全靠推理没底：
 *   1. 3 列主题色卡会不会有人被挤到下一行（等分网格 + rpx 的老坑）
 *   2. 卡片里的色块尺寸下，六套主题能不能一眼分开、选中态认不认得出
 *   3. 图标样式卡（缩略图 64rpx × 4 张 + 名称 + 描述 + 勾）在 694rpx 宽里放不放得下
 *   4. 非默认主题下（樱粉 + 插画），这一页整体读起来成不成立 ——
 *      这一页是"底色最该被看见"的地方，底色不对整个页面就垮了
 *
 * ⚠️ 测不出：导航栏底色、backdrop-filter、点击事件 —— 只有真机能验。
 */
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { wxmlToHtml, classesInWxml, classesInHtml } = require('./lib/wxml2html.cjs');

const MP = path.join(__dirname, '..', 'miniprogram');
const OUT = path.join(__dirname, '..', '.workbuddy', 'preview');
const W = 375;
const FRAME_H = 830;
const RPX = W / 750;

if (!global.wx) global.wx = {};
global.wx.arrayBufferToBase64 = (b) => Buffer.from(b).toString('base64');
const THEME = require(path.join(MP, 'utils', 'theme.js'));
const ICONSTYLE = require(path.join(MP, 'utils', 'iconStyle.js'));

function load(file) {
  return fs.readFileSync(path.join(MP, file), 'utf8')
    .replace(/(-?\d*\.?\d+)rpx/g, (_, n) => (Number(n) * RPX).toFixed(3) + 'px')
    .replace(/(^|\n)(\s*)page(\s*\{)/g, '$1$2.mp-frame$3')
    .replace(/100vh/g, 'auto');
}

// ---------------------------------------------------------------- 抽取真实 wxml
const WXML = fs.readFileSync(path.join(MP, 'pages/appearance/index.wxml'), 'utf8');
// 去掉最外层 <view class="ap ..."> 与它的闭合，只取内部（外层由渲染台补，方便套手机框）
const inner = WXML.replace(/^\s*<view class="ap[^"]*">/, '').replace(/<\/view>\s*$/, '');

const PACKS = THEME.packOptions();
const SAMPLES = ['studying-record.png', 'recite-vocabulary.png', 'mindmap.png'];
const STYLES = ICONSTYLE.options().map((s) => ({
  key: s.key, label: s.label, desc: s.desc, dir: s.dir, samples: SAMPLES,
}));

const CASES = [
  { pack: 'lake', style: 'classic', cap: '① 默认：湖蓝 + 经典图标' },
  { pack: 'sakura', style: 'cartoon', cap: '② 换成樱粉 + 插画后（整页一起变）' },
];

let problems = 0;
const rendered = [];

for (const c of CASES) {
  const accent = (PACKS.find((x) => x.key === c.pack) || PACKS[0]).accent;
  const scope = {
    tk: 'mp-bg-' + c.pack + ' mp-ac-' + accent,
    themes: PACKS,
    themeBg: c.pack,
    iconStyles: STYLES,
    iconStyleKey: c.style,
  };
  const html = wxmlToHtml(inner, scope);

  const missing = [...classesInWxml(inner, scope)].filter((k) => !classesInHtml(html).has(k));
  if (missing.length) {
    problems++;
    console.log('✗ ' + c.cap + ' 少渲染了类名：' + missing.join('、'));
  }
  rendered.push({ cap: c.cap, html, tk: scope.tk });
}
console.log(problems === 0 ? '✓ 类名交叉核对通过（wxml 里的类名全部出现在渲染结果里）' : '');

// 图标在浏览器里要能用 file:// 打开（小程序里是绝对路径 /images/…）
const IMG_BASE = pathToFileURL(path.join(MP, 'images')).href;

const page = `<!doctype html>
<html><head><meta charset="utf-8"><style>
${load('app.wxss')}
${load('pages/appearance/index.wxss')}
body { margin: 0; padding: 24px; background: #eef1f6; font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; }
.board { display: flex; gap: 22px; align-items: flex-start; }
.col { width: ${W}px; }
.cap { margin-bottom: 10px; font-size: 13px; font-weight: 600; color: #334155; }
.me, .ap { border-radius: 22px; overflow: hidden; box-shadow: 0 10px 30px -12px rgba(15,23,42,.28); }
</style></head><body>
<div class="board">
  ${rendered.map((r) => `<div class="col"><div class="cap">${r.cap}</div>
    <div class="mp-frame ${r.tk}"><div class="ap" style="min-height:${FRAME_H}px">${r.html}</div></div>
  </div>`).join('')}
</div>
</body></html>`.replace(/src="\/images\//g, 'src="' + IMG_BASE + '/');

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'appearance-final.html'), page, 'utf8');
console.log('已生成 .workbuddy/preview/appearance-final.html');

// ---------------------------------------------------------------- 图标卡特写
// 整页图里缩略图只有 64rpx（≈32px），看不出"插画那套是不是没加载出来"。
// 单独用 375px 宽的小视口出一张 —— 图小，在查看器里就是放大的。
const iA = inner.indexOf('<!-- ==================== 图标');
const iB = inner.indexOf('<!-- ==================== 以后的项');
if (iA < 0 || iB < 0) throw new Error('图标段锚点没命中');
const iconBlock = inner.slice(iA, iB);
const iconScope = {
  tk: 'mp-bg-lake mp-ac-blue',
  themes: PACKS, themeBg: 'lake',
  iconStyles: STYLES, iconStyleKey: 'classic',
};
const iconHtml = wxmlToHtml(iconBlock, iconScope);
const missingIcon = [...classesInWxml(iconBlock, iconScope)].filter((k) => !classesInHtml(iconHtml).has(k));
console.log(missingIcon.length ? '✗ 图标段少渲染：' + missingIcon.join('、') : '✓ 图标段类名核对通过');

const iconPage = `<!doctype html>
<html><head><meta charset="utf-8"><style>
${load('app.wxss')}
${load('pages/appearance/index.wxss')}
body { margin: 0; padding: 14px; background: #eef1f6; font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; }
.ap { border-radius: 18px; }
</style></head><body>
<div class="mp-frame ${iconScope.tk}"><div class="ap">${iconHtml}</div></div>
</body></html>`.replace(/src="\/images\//g, 'src="' + IMG_BASE + '/');
fs.writeFileSync(path.join(OUT, 'appearance-icons.html'), iconPage, 'utf8');
console.log('已生成 .workbuddy/preview/appearance-icons.html');
console.log('下一步：node scripts/shot.cjs .workbuddy/preview/appearance-final.html .workbuddy/preview/appearance-final.png 900 900');
console.log('        node scripts/shot.cjs .workbuddy/preview/appearance-icons.html .workbuddy/preview/appearance-icons.png 360 300');

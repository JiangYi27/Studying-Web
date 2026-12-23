/**
 * 主题组件专用渲染台（只验「外观」分组与两个选择弹层）
 *
 * 为什么单独写一个，而不是用 wxml2html.js：
 *   那套通用工具链在本机已经不存在了（.workbuddy/ 下只剩 memory/），
 *   重建它需要给 21 个页面各写 fixture，是另一个量级的工程。
 *   而这次新增的东西是**自包含的一个组件**（两行 + 两个弹层），
 *   不需要页面数据、不需要事件、不需要 API —— 一份手写 HTML 就够。
 *
 * 它验的是四件靠推理没底的事：
 *   1. 6 个主题包的小色块能不能一眼分开（单用底色那 6 个近白色做色块会全一样）
 *   2. 3 列 / 4 列网格会不会有人被挤到下一行（等分 + rpx 的老坑）
 *   3. 非湖蓝主题下，页面底色 + 玻璃卡 + 文字到底好不好看、有没有糊
 *   4. 列表行里插了色块之后，右侧文案与箭头还对不对齐
 *
 * ⚠️ 它测不出：导航栏/窗口底色、backdrop-filter、以及任何事件绑定 —— 那些只有真机能验。
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const MP = path.join(__dirname, '..', 'miniprogram');
const OUT = path.join(__dirname, '..', '.workbuddy', 'preview');
const CHROME = 'C:\\Users\\JiangYi\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe';

const W = 375;
const FRAME_H = 812;
const RPX = W / 750;

if (!global.wx) global.wx = {};
global.wx.arrayBufferToBase64 = (b) => Buffer.from(b).toString('base64');
const ICONS = require(path.join(MP, 'utils', 'icons.js'));
const THEME = require(path.join(MP, 'utils', 'theme.js'));
const ic = (n, c, s, w) => ICONS.icon(n, c, s, w);

function css(file) {
  return fs.readFileSync(path.join(MP, file), 'utf8')
    // rpx → px（750rpx = 屏宽）
    .replace(/(-?\d*\.?\d+)rpx/g, (_, n) => (Number(n) * RPX).toFixed(3) + 'px')
    // page 选择器换成手机框：预览里没有小程序那个 page 元素
    .replace(/(^|\n)(\s*)page(\s*\{)/g, '$1$2.mp-frame$3')
    // ⚠️ 100vh 必须映射成手机框高度，不能让它取浏览器视口高度 ——
    //    否则框里内容比框还高，测量与观感全偏（这条在别的页面上踩过）。
    .replace(/100vh/g, FRAME_H + 'px');
}

const APP_CSS = css('app.wxss');
const ST_CSS = css('pages/settings/index.wxss');

const PACKS = THEME.packOptions();

function rows(curBg) {
  const hitBg = PACKS.find((p) => p.key === curBg) || PACKS[0];
  return `
  <div class="section-title">外观</div>
  <div class="list-card">
    <div class="row-item">
      <img class="st-row-ic" src="${ic('layers', '#64748b', 19, 1.9)}">
      <span class="st-row-k">主题</span>
      <div class="st-dot" style="background:linear-gradient(90deg, ${hitBg.sw[0]} 0%, ${hitBg.sw[0]} 50%, ${hitBg.accentHex} 50%, ${hitBg.accentHex} 100%)"></div>
      <span class="st-row-v">${hitBg.name}</span>
      <img class="st-arrow" src="${ic('chevronRight', '#cbd5e1', 19, 2)}">
    </div>
    <div class="row-item">
      <img class="st-row-ic" src="${ic('refresh', '#64748b', 19, 1.9)}">
      <span class="st-row-k">恢复默认外观</span>
      <img class="st-arrow" src="${ic('chevronRight', '#cbd5e1', 19, 2)}">
    </div>
  </div>`;
}

function packSheet(cur) {
  return `
  <div class="sheet-mask">
    <div class="sheet">
      <div class="sheet-bar"></div>
      <div class="sheet-head">
        <div class="grow"><div class="sheet-title">主题</div>
          <div class="sheet-sub">底色、首页晨光卡与按钮颜色，一起换</div></div>
        <div class="sheet-x"></div>
      </div>
      <div class="sheet-body">
        <div class="pk-grid">
          ${PACKS.map((p) => `
          <div class="pk${p.key === cur ? ' pk-on' : ''}">
            <div class="pk-chip" style="background:linear-gradient(140deg, ${p.sw[0]}, ${p.sw[1]})"><div class="pk-ac" style="background:${p.accentHex}"></div></div>
            <span class="pk-name">${p.name}</span>
            <span class="pk-ck">${p.key === cur ? '✓' : ''}</span>
          </div>`).join('')}
        </div>
        <div class="sh-count pk-note">卡片底是这套主题的页面底色，右下那个小方块是它的按钮颜色。两者绑定，一起换。</div>
        <div class="row sh-acts"><div class="btn btn-primary grow">完成</div></div>
      </div>
    </div>
  </div>`;
}


/**
 * 从生成出来的 app.wxss 里抽出某主题包某档的 background 值，并可把 alpha 乘一个系数。
 *
 * 为什么要抽真实值而不是另写一份：这是拿来做「浓淡两档对比图」的 ——
 * 若预览里的值和线上跑的不是同一份，那这张对比图就只是示意图，
 * 他选完浓的那档、实现出来却不是那样，等于又骗一轮。
 */
function packBg(key, kind, alphaScale) {
  const re = new RegExp('\\.mp-bg-' + key + '\\s*\\{([\\s\\S]*?)\\n\\}');
  const m = APP_CSS.match(re);
  if (!m) throw new Error('取不到 .mp-bg-' + key);
  const v = m[1].match(new RegExp('--' + kind + ':\\s*([\\s\\S]*?);'));
  if (!v) throw new Error('取不到 --' + kind);
  let out = v[1].trim();
  if (!alphaScale) return out;
  // 只调 rgba() 的第 4 位（雾的 alpha），不动底渐变里的 hex
  return out.replace(/rgba\((\d+),\s*(\d+),\s*(\d+),\s*(0?\.\d+)\)/g,
    (_, r, g, b, a) => `rgba(${r}, ${g}, ${b}, ${Math.min(0.6, Number(a) * alphaScale).toFixed(2)})`);
}

/** 一张卡片，用来看这一套底色 + 玻璃卡 + 文字的实际观感 */
const CARD = `
  <div class="list-card">
    <div class="row-item">
      <span class="st-row-k">今日任务</span>
      <span class="st-row-v">还差 12 词</span>
    </div>
    <div class="row-item">
      <span class="st-row-k">连续打卡</span>
      <span class="st-row-v">7 天</span>
    </div>
  </div>
  <div class="btn btn-primary" style="width:100%;box-sizing:border-box">开始今天的练习</div>`;

/**
 * 手机框。
 * ⚠️ 必须真的存在 .mp-frame 这个元素，不能只把 page{} 的选择器改个名就完事：
 *   · .mp-frame 带 transform → 弹层的 position:fixed 才会以它为包含块；
 *     少了这层，弹层会相对浏览器窗口定位，全部堆到文档底部（截图里就是一片错位）。
 *   · page{} 里的 --bg 与页面底色也是挂在这一层上的。
 * 主题类挂在 .mp-frame 上，页面根容器 .st 从它继承。
 */
function frame(bg, ac, inner) {
  return `<div class="mp-frame mp-bg-${bg} mp-ac-${ac}"><div class="st">${inner}</div></div>`;
}

const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  * { animation-duration: 0s !important; transition-duration: 0s !important; }
  html, body { margin: 0; background: #5b6472; font-family: system-ui, -apple-system, 'PingFang SC', sans-serif; }
  body { padding: 20px; }
  .board { display: flex; flex-direction: row; align-items: flex-start; gap: 20px; }
  .col { display: flex; flex-direction: column; gap: 8px; }
  .cap { color: #fff; font-size: 13px; font-weight: 500; }
  .mp-frame {
    position: relative; width: ${W}px; height: ${FRAME_H}px;
    overflow-y: auto; overflow-x: hidden;
    transform: translateZ(0);
    scrollbar-width: none;
  }
  .mp-frame::-webkit-scrollbar { width: 0; }
  /* 根容器 .st 自己就是手机框那一层：去掉它重复的 min-height，交给 frame */
  .st { position: relative; box-sizing: border-box; min-height: 100%; padding: 28px 14px 30px; }
${APP_CSS}
${ST_CSS}
</style></head><body>
<div class="board">
  <div class="col"><div class="cap">湖蓝 · 外观分组（无弹层）</div>
    ${frame('lake', 'blue', rows('lake'))}</div>
  <div class="col"><div class="cap">湖蓝 · 「主题」弹层</div>
    ${frame('lake', 'blue', rows('lake') + packSheet('lake'))}</div>
  <div class="col"><div class="cap">暖砂 · 「主题」弹层（选中另一套）</div>
    ${frame('sand', 'amber', rows('sand') + packSheet('sand'))}</div>
</div>
<div class="board" style="margin-top:26px">
  ${PACKS.map((p) => `<div class="col"><div class="cap">${p.name} · 底色 + 它绑定的强调色</div>
    ${frame(p.key, p.accent, `<div style="height:724px">${CARD}</div>`)}</div>`).join('')}
</div>
</body></html>`;

fs.mkdirSync(OUT, { recursive: true });
const file = path.join(OUT, "theme-component.html");
fs.writeFileSync(file, html, 'utf8');
console.log('written', file, html.length, 'bytes');

// 截图交给 scripts/shot.cjs（CDP 通道）。这里不自己调 chrome：
// `--headless --screenshot` 在本机会静默失败（不出图也不报错），别再走那条路。
console.log("下一步：node scripts/shot.cjs .workbuddy/preview/theme-component.html .workbuddy/preview/theme-1.png 1205 860");

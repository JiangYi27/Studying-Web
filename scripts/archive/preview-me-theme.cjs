/**
 * 「我的」页 · 主题切换入口的三个形态（同数据对比）
 *
 * ⚠️ 这是**选形态**用的图，HTML 是手写的（结构照着 wxml 抄，但终究是抄的）。
 *    形态已定为 A，落地后的复核请用 preview-me-theme-final.cjs（读真实 wxml）。
 *    留着它只为以后回看当时的三套摆法。
 *
 * 要回答的问题：
 *   把「背景/主题」的选择搬到「我的」页，摆在哪儿、做成什么样最省事？
 *   三种形态的区别**不在装饰**，在「几步能换完」和「占不占一格位置」：
 *     A 独立主题条    —— 平铺 6 个色卡，点一下即换（1 步，新增一个区块）
 *     B 并入更多列表  —— 一行「主题」，点开弹层再选（2 步，不新增区块）
 *     C 嵌进更多卡顶  —— 平铺 6 个色卡，点一下即换（1 步，不新增区块）
 *
 * ⚠️ 用的是各页面**真实的 wxss 与真实类名**（.panel / .hero / .row-item /
 *    .section-title / .mp-bg-* / .mp-ac-*），只有 .th-* 这一组是待写入
 *    pages/me/index.wxss 的新样式 —— 所以图上是「实现完的样子」，不是示意图。
 *
 * ⚠️ 测不出：导航栏/窗口底色、backdrop-filter、点击事件。
 */
const fs = require('fs');
const path = require('path');

const MP = path.join(__dirname, '..', 'miniprogram');
const OUT = path.join(__dirname, '..', '.workbuddy', 'preview');

const W = 375;
const FRAME_H = 560;
const RPX = W / 750;

if (!global.wx) global.wx = {};
global.wx.arrayBufferToBase64 = (b) => Buffer.from(b).toString('base64');
const ICONS = require(path.join(MP, 'utils', 'icons.js'));
const THEME = require(path.join(MP, 'utils', 'theme.js'));
const ic = (n, c, s, w) => ICONS.icon(n, c, s, w);

const rpx = (s) => s.replace(/(-?\d*\.?\d+)rpx/g, (_, n) => (Number(n) * RPX).toFixed(3) + 'px');

function css(file) {
  return rpx(fs.readFileSync(path.join(MP, file), 'utf8'))
    .replace(/(^|\n)(\s*)page(\s*\{)/g, '$1$2.mp-frame$3')
    .replace(/100vh/g, FRAME_H + 'px');
}

const APP_CSS = css('app.wxss');
const ME_CSS = css('pages/me/index.wxss');
// B 形态那行要用设置页的 .st-dot / .st-row-v（「列表行右侧的值」那对通用样式）。
// 真落地时这两个类要么提到 app.wxss 共享、要么在 me 页再写一份 —— 这是 B 的额外成本，图里先按最省的方式拼。
const ST_CSS = css('pages/settings/index.wxss');

const PACKS = THEME.packOptions();
const CUR = 'lake';
// theme.js 没导出 meta（那是内部函数），从 packOptions 里取
const acOf = (k) => (PACKS.find((x) => x.key === k) || PACKS[0]).accent;

// ---------------------------------------------------------------- 页面内容
const USER = { nick: '小江同学', lv: 7, sig: '把今天的词背完就睡', exp: 320, need: 500, today: 40 };
const DATA = { days: 128, hours: 76.5, badges: 12, badgeTotal: 24, rank: 8 };

function hero() {
  return `
  <div class="hero">
    <div class="hero-body">
      <div class="hero-top">
        <div class="hero-ava">江</div>
        <div class="hero-info">
          <div class="hero-name">
            <span class="hero-nick">${USER.nick}</span>
            <span class="hero-lv">Lv.${USER.lv}</span>
          </div>
          <div class="hero-sig">${USER.sig}</div>
        </div>
        <img class="hero-go" src="${ic('chevronRight', '#94a3b8', 18, 2.2)}">
      </div>
      <div class="hero-exp">
        <div class="hero-exp-row">
          <span class="hero-exp-k">经验</span>
          <span class="hero-exp-v">${USER.exp} / ${USER.need}</span>
          <span class="hero-today">今日 +${USER.today}</span>
        </div>
        <div class="hero-bar">
          <div class="hero-bar-fill" style="width:${(USER.exp / USER.need * 100).toFixed(0)}%"></div>
        </div>
      </div>
    </div>
  </div>`;
}

function dataCard() {
  return `
  <div class="panel data-card">
    <div class="gc-cell"><div class="stat-num">${DATA.days}<span class="stat-unit">天</span></div><div class="stat-lbl">学习天数</div></div>
    <div class="gc-cell"><div class="stat-num">${DATA.hours}<span class="stat-unit">h</span></div><div class="stat-lbl">累计时长</div></div>
    <div class="gc-cell"><div class="stat-num">${DATA.badges}<span class="stat-unit">/${DATA.badgeTotal}</span></div><div class="stat-lbl">已获徽章</div></div>
    <div class="gc-cell"><div class="stat-num">${DATA.rank}<span class="stat-unit">名</span></div><div class="stat-lbl">全站排名</div></div>
  </div>`;
}

const LINK_ICONS = {
  dashboard: ['dashboard', '#2563eb'],
  wrong: ['wrongbook', '#dc2626'],
  badge: ['medal', '#0891b2'],
  chat: ['chat', '#475569'],
  layers: ['layers', '#64748b'],
};

function moreRows(withThemeRow) {
  const themeRow = `
    <div class="row-item">
      <div class="lnk-ic ic-slate"><img class="lnk-ic-img" src="${ic('layers', '#64748b', 19, 2)}"></div>
      <div class="grow row-main">主题</div>
      <div class="st-dot" style="background:linear-gradient(90deg, ${PACKS[0].sw[0]} 0 50%, ${PACKS[0].accentHex} 50% 100%)"></div>
      <span class="st-row-v">${PACKS[0].name}</span>
      <img class="lnk-arrow" src="${ic('chevronRight', '#cbd5e1', 20, 2)}">
    </div>`;
  return `
  <div class="section-title">更多</div>
  <div class="panel list-card">
    ${withThemeRow ? themeRow : ''}
    ${moreRowsInner()}
  </div>`;
}

/** 6 个主题色卡。色块 = 底色代表色（两色渐变），左下角那颗小胶囊 = 这套主题的按钮色 */
function chips() {
  return PACKS.map((p) => `
    <div class="th${p.key === CUR ? ' th-on' : ''}">
      <div class="th-chip" style="background:linear-gradient(140deg, ${p.sw[0]}, ${p.sw[1]})">
        <div class="th-ac" style="background:${p.accentHex}"></div>
      </div>
      <span class="th-name">${p.name}</span>
    </div>`).join('');
}

const VARIANTS = {
  A: () => `
    <div class="section-title">主题</div>
    <div class="panel theme-card">
      <div class="th-grid">${chips()}</div>
    </div>
    ${moreRows(false)}`,

  B: () => `
    ${dataCard()}
    ${moreRows(true)}`,

  C: () => `
    ${dataCard()}
    <div class="section-title">更多</div>
    <div class="panel list-card">
      <div class="theme-card-inline">
        <div class="th-grid">${chips()}</div>
      </div>
      ${moreRowsInner()}
    </div>`,
};

/** 「更多」那 4 行，不含外层卡片与标题（C 形态要把它们塞进同一张卡） */
function moreRowsInner() {
  const row = (kind, cls, name, tail) => `
    <div class="row-item">
      <div class="lnk-ic ${cls}"><img class="lnk-ic-img" src="${ic(LINK_ICONS[kind][0], LINK_ICONS[kind][1], 19, 2)}"></div>
      <div class="grow row-main">${name}</div>
      ${tail || ''}
      <img class="lnk-arrow" src="${ic('chevronRight', '#cbd5e1', 20, 2)}">
    </div>`;
  return row('dashboard', 'ic-indigo', '学习记录')
    + row('wrong', 'ic-red', '我的错题本', '<div class="lnk-cnt">37</div>')
    + row('badge', 'ic-violet', '成就徽章', `<div class="lnk-cnt">${DATA.badges} / ${DATA.badgeTotal}</div>`)
    + row('chat', 'ic-slate', '意见反馈');
}

// ---------------------------------------------------------------- 新样式（待写入 me/index.wxss）
const NEW_CSS = rpx(`
/* ---- 主题色卡（新增）---- */
.theme-card { padding: 22rpx 28rpx 24rpx; }

.theme-card-inline { padding: 20rpx 0 6rpx; border-bottom: 1rpx solid rgba(var(--brand-rgb), 0.12); }

.th-grid { display: flex; flex-direction: row; }

.th {
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 16.666%;
  padding: 0 5rpx;
}

.th:first-child { padding-left: 0; }
.th:last-child { padding-right: 0; }

.th-chip {
  position: relative;
  width: 100%;
  height: 76rpx;
  border-radius: var(--r-sm);
  border: 1rpx solid rgba(15, 23, 42, 0.06);
}

.th-ac {
  position: absolute;
  right: 8rpx;
  bottom: 8rpx;
  width: 26rpx;
  height: 10rpx;
  border-radius: var(--r-pill);
  box-shadow: 0 0 0 2rpx rgba(255, 255, 255, 0.95);
}

.th-on .th-chip { box-shadow: 0 0 0 4rpx var(--brand); border-color: transparent; }

.th-name {
  display: block;
  margin-top: 8rpx;
  font-size: 21rpx;
  color: var(--ink-4);
}

.th-on .th-name { color: var(--brand-deep); font-weight: 600; }
`);

// ---------------------------------------------------------------- 组装
function frame(kind) {
  return `
  <div class="mp-frame mp-bg-${CUR} mp-ac-${acOf(CUR)}">
    <div class="me">
      <div class="me-body">
        ${hero()}
        ${kind === 'A' ? dataCard() + VARIANTS.A() : VARIANTS[kind]()}
      </div>
    </div>
  </div>`;
}

const CAPS = {
  A: '① A · 独立主题条（平铺 6 格，点一下即换）',
  B: '② B · 并入「更多」列表（一行，点开弹层再选）',
  C: '③ C · 嵌进「更多」卡顶部（平铺，不新增卡片）',
};

/** 色卡特写：整页图里色块只有 48×38px，看不出颜色对不对，单独放大一版 */
const ZOOM_ROW = `
<div class="zoom-cap">主题条特写（放大 1.5×）—— 看 6 套色卡能不能一眼分开、选中环清不清楚</div>
<div class="zoom-board">
  <div class="zoom-col"><div class="zoom-lbl">A / C 平铺色卡</div>
    <div class="panel theme-card"><div class="th-grid">${chips()}</div></div>
  </div>
  <div class="zoom-col"><div class="zoom-lbl">B 列表行</div>
    <div class="panel list-card" style="margin:0">
      <div class="row-item">
        <div class="lnk-ic ic-slate"><img class="lnk-ic-img" src="${ic('layers', '#64748b', 19, 2)}"></div>
        <div class="grow row-main">主题</div>
        <div class="st-dot" style="background:linear-gradient(90deg, ${PACKS[0].sw[0]} 0 50%, ${PACKS[0].accentHex} 50% 100%)"></div>
        <span class="st-row-v">${PACKS[0].name}</span>
        <img class="lnk-arrow" src="${ic('chevronRight', '#cbd5e1', 20, 2)}">
      </div>
    </div>
  </div>
</div>`;

const html = `<!doctype html>
<html><head><meta charset="utf-8"><style>
${APP_CSS}
${ME_CSS}
${ST_CSS}
${NEW_CSS}
body { margin: 0; padding: 26px; background: #eef1f6; font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; }
.board { display: flex; gap: 22px; align-items: flex-start; }
.col { width: ${W}px; }
.cap { margin-bottom: 8px; font-size: 13px; font-weight: 600; color: #334155; }
.sub { margin-bottom: 10px; font-size: 11px; color: #64748b; line-height: 1.5; }
.mp-frame, .me { height: ${FRAME_H}px; }
.mp-frame { height: auto; }
.me { overflow: hidden; border-radius: 22px; box-shadow: 0 10px 30px -12px rgba(15,23,42,.28); }
/* 预览里 scroll-view 换成普通 div：只显示框内这一段，模拟滚动到顶部时的画面 */
.me-body { overflow: hidden; }

</style></head><body>
<div class="board">
  ${['A', 'B', 'C'].map((k) => `<div class="col">
    <div class="cap">${CAPS[k]}</div>
    <div class="sub">${k === 'A' ? '新增一个「主题」区块。1 步换完。' : k === 'B' ? '不新增区块。2 步换完（要先点开弹层）。' : '不新增卡片。1 步换完。'}</div>
    ${frame(k)}
  </div>`).join('')}
</div>
</body></html>`;

/**
 * 色卡特写页（单独一张，小视口截）。
 *
 * ⚠️ 不用 CSS zoom 放大：zoom 与 flex 混用在 Chrome 里有渲染怪异
 *    （试过 zoom:1.5，色块直接不画了）。改用「小视口截图」——
 *    图本身就是 400px 宽，在查看器里按原尺寸放大显示，细节自然更大。
 */
function chipPage() {
  return `<!doctype html>
<html><head><meta charset="utf-8"><style>
${APP_CSS}
${ME_CSS}
${ST_CSS}
${NEW_CSS}
body { margin: 0; padding: 14px; background: #eef1f6; font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; }
.lbl { margin: 14px 0 6px; font-size: 12px; font-weight: 600; color: #334155; }
.solo { width: 331px; }   /* 375 - 2×22px 边距 */
</style></head><body>
<div class="lbl">A / C · 平铺色卡（当前选中「湖蓝」）</div>
<div class="solo mp-frame mp-bg-${CUR} mp-ac-${acOf(CUR)}">
  <div class="panel theme-card" style="margin:0"><div class="th-grid">${chips()}</div></div>
</div>
<div class="lbl">C · 嵌进「更多」卡顶部（上下关系）</div>
<div class="solo mp-frame mp-bg-${CUR} mp-ac-${acOf(CUR)}">
  <div class="panel list-card" style="margin:0">
    <div class="theme-card-inline"><div class="th-grid">${chips()}</div></div>
    ${moreRowsInner()}
  </div>
</div>
<div class="lbl">B · 「更多」列表里的一行</div>
<div class="solo mp-frame mp-bg-${CUR} mp-ac-${acOf(CUR)}">
  <div class="panel list-card" style="margin:0">
    <div class="row-item">
      <div class="lnk-ic ic-slate"><img class="lnk-ic-img" src="${ic('layers', '#64748b', 19, 2)}"></div>
      <div class="grow row-main">主题</div>
      <div class="st-dot" style="background:linear-gradient(90deg, ${PACKS[0].sw[0]} 0 50%, ${PACKS[0].accentHex} 50% 100%)"></div>
      <span class="st-row-v">${PACKS[0].name}</span>
      <img class="lnk-arrow" src="${ic('chevronRight', '#cbd5e1', 20, 2)}">
    </div>
  </div>
</div>
</body></html>`;
}

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'me-theme.html'), html, 'utf8');
fs.writeFileSync(path.join(OUT, 'me-theme-chip.html'), chipPage(), 'utf8');
console.log('已生成 .workbuddy/preview/me-theme.html');
console.log('下一步：node scripts/shot.cjs .workbuddy/preview/me-theme.html .workbuddy/preview/me-theme.png 1240 760');
console.log('        node scripts/shot.cjs .workbuddy/preview/me-theme-chip.html .workbuddy/preview/me-theme-chip.png 360 520');

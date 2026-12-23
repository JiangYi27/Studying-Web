/**
 * 小程序主题系统 · 一次性生成脚本
 *
 * 为什么要有这个脚本：
 *   小程序的 CSS 变量 JS 读不到（wx.getSystemInfo 之类拿不到），
 *   所以「主题色值」必须同时落两处：
 *     ① app.wxss 的 .mp-bg-* / .mp-ac-* 类  → 给 CSS 用
 *     ② utils/theme.js 的 NAV 表            → 给 wx.setNavigationBarColor / setBackgroundColor 用
 *   手写两遍必然漂移。这里把色值当唯一数据源，两处都由它生成。
 *
 * 另一个硬约束（决定了本文件为什么这么啰嗦）：
 *   app.wxss 里已有一条明确注释 —— 小程序 WebView 对「渐变里再嵌 var()」支持参差，
 *   所以 background 一律写**字面值**，不能写成「主题给色相 + 全局拼配方」。
 *   代价就是每套主题要把 4 种配方（淡/中/浓/排行榜）各写一遍。
 *   注意：本文件只负责「页面底色 + 品牌色阶」，不动卡片玻璃（那属于后续批次）。
 */

const fs = require('fs');
const path = require('path');

const MP = path.join(__dirname, '..', 'miniprogram');
const WXSS = path.join(MP, 'app.wxss');
const THEME_JS = path.join(MP, 'utils', 'theme.js');

// ============================================================
// 配方骨架
//
// 四种落点/浓度，各自对应一批页面的**现状值**，保证「默认主题 = 现在的样子」：
//   plain 淡版（0.20 档）→ app.wxss 原 --soft-page，12 个实色白卡页在用
//   hero  中版（0.26 档）→ 首页 .home 原值（首页刻意压淡一档，别压过浅色 Hero）
//   glass 浓版（0.34 档）→ me / settings 原值，各玻璃页在用
//   rank  浓版 + rpx 固定落点 → 排行榜原值
//     ⚠️ 排行榜必须保留 rpx 落点（不能换成百分比）：页面高度随榜单行数变
//        （4 行 vs 21 行差一倍），百分比落点会跟着飘、光晕整团落进空白区。
// ============================================================
const SIZE = ['760rpx 560rpx', '680rpx 520rpx', '720rpx 580rpx', '880rpx 720rpx'];
const STOP = ['62%', '60%', '62%', '64%'];

const RECIPES = {
  plain: {
    pos: ['4% -6%', '106% 4%', '96% 52%', '40% 112%'],
    size: SIZE, stop: STOP, angle: '168deg',
  },
  hero: {
    pos: ['4% -6%', '106% 6%', '96% 48%', '40% 112%'],
    size: SIZE, stop: STOP, angle: '168deg',
  },
  glass: {
    pos: ['4% -6%', '106% 4%', '96% 48%', '40% 112%'],
    size: SIZE, stop: STOP, angle: '168deg',
  },
  rank: {
    pos: ['30rpx -80rpx', '720rpx 40rpx', '660rpx 330rpx', '40rpx 620rpx', '320rpx 1240rpx'],
    size: ['760rpx 560rpx', '680rpx 520rpx', '620rpx 520rpx', '720rpx 580rpx', '840rpx 700rpx'],
    stop: ['62%', '60%', '62%', '64%', '64%'],
    angle: '168deg',
  },
};

// ============================================================
// 每套主题包声明一个 accent —— **强调色与主题包绑定**（2026-10-06 按要求改的）：
//   选主题 = 底色 + 首页 Hero + 强调色一起定，用户不能再单独挑强调色。
//   所以每套的 accent 必须与 ACCENTS 里存在的 key 对上（verify 脚本会查）。
//   accent 一律取**同色相家族**：换一套主题就是换一种"天气"，不是换一块布。
//
// 6 套主题包（2026-10-06 调过浓度：湖蓝保持线上原值不动，
//   其余 5 套起初写得太淡，截图对比后提到与湖蓝同档 alpha 并把底色染色加深一档 ——
//   依据是「换了主题要看得出来」，而不是主观加减；湖蓝不动是因为它是默认观感，改了就是改版）
// 6 套主题包
//
// 每套 = 一个色相家族：4 团雾的色相 + 底色浅渐变 + 首页 Hero 的底/光/高光 + 导航栏底。
// alpha 顺序固定为 [淡, 中, 浓, 排行榜第5团]，与上面 RECIPES 对应。
//   fogs: 4 个色相（rank 用第 5 个补齐）
//   base: 底渐变的 4 格
//   alphas: { plain:[4个], hero:[4个], glass:[4个], rank:[5个] }
//
// 「湖蓝」四组值全部抄自现状，改它等于改默认观感 —— 要动先想清楚。
// 其余 5 套是**新配色**，Hue 取自 Web 端 HERO_THEMES 里同名的几套（网站已有成品）。
// ============================================================
const PACKS = [
  {
    key: 'lake', name: '湖蓝', nav: '#eef5fa', accent: 'blue',
    // 选择器里的代表色（两格渐变）——nav 那种近白色做色块 6 个包看着一样，不能用
    sw: ['#8fc0f5', '#7fd3e8'],
    fogs: [[37, 99, 235], [56, 189, 248], [14, 165, 233], [13, 148, 136]],
    // 湖蓝的四组现状值本来就不一致，逐条照抄（改它 = 改默认观感）：
    //   实色白卡页  1/3 团是 37,99,235 与 14,165,233
    //   首页与玻璃页 1/3 团是 59,130,246（同一个蓝重复两次，撑出层次）
    fogsBy: {
      plain: [[37, 99, 235], [56, 189, 248], [14, 165, 233], [13, 148, 136]],
      hero: [[59, 130, 246], [56, 189, 248], [59, 130, 246], [13, 148, 136]],
      glass: [[59, 130, 246], [56, 189, 248], [59, 130, 246], [13, 148, 136]],
      rank: [[59, 130, 246], [56, 189, 248], [59, 130, 246], [13, 148, 136]],
    },
    base: ['#eef5fa', '#e9f2f9', '#ecf2f9', '#eef5f9'],
    heroBase: ['#eaf2f9', '#e8f0f8', '#ebf1f9', '#eaf2f9'],
    alphas: { plain: [0.20, 0.20, 0.14, 0.18], hero: [0.30, 0.22, 0.20, 0.26], glass: [0.34, 0.26, 0.24, 0.30], rank: [0.34, 0.26, 0.26, 0.30, 0.24] },
    heroCard: ['#cffafe', '#bae6fd', '#bfdbfe'],
    heroGlow: ['rgba(255,255,255,0.72)', 'rgba(59,130,246,0.16)', 'rgba(6,182,212,0.14)'],
    heroShine: 'rgba(6,182,212,0.35)',
    heroShadow: 'rgba(59, 130, 246, 0.14)',
  },
  {
    key: 'dusk', name: '紫暮', nav: '#f4f0fd', accent: 'violet',
    // 选择器里的代表色（两格渐变）——nav 那种近白色做色块 6 个包看着一样，不能用
    sw: ['#b7a6f2', '#9aa6f0'],
    fogs: [[124, 58, 237], [139, 92, 246], [99, 102, 241], [168, 85, 247]],

    base: ['#efe7fc', '#e9dffa', '#ece2fb', '#efe7fc'],
    heroBase: null,
    alphas: { plain: [0.18, 0.18, 0.13, 0.16], hero: [0.26, 0.20, 0.18, 0.22], glass: [0.30, 0.24, 0.22, 0.26], rank: [0.30, 0.24, 0.24, 0.26, 0.22] },
    heroCard: ['#ede9fe', '#ddd6fe', '#c7d2fe'],
    heroGlow: ['rgba(255,255,255,0.72)', 'rgba(139,92,246,0.18)', 'rgba(99,102,241,0.14)'],
    heroShine: 'rgba(139,92,246,0.35)',
    heroShadow: 'rgba(124, 58, 237, 0.13)',
  },
  {
    key: 'mint', name: '薄荷', nav: '#ecf8f4', accent: 'emerald',
    // 选择器里的代表色（两格渐变）——nav 那种近白色做色块 6 个包看着一样，不能用
    sw: ['#8fdec4', '#8fd8d8'],
    fogs: [[16, 185, 129], [20, 184, 166], [6, 182, 212], [34, 197, 94]],

    base: ['#e6f6f1', '#e0f3ed', '#e3f5ef', '#e6f6f1'],
    heroBase: null,
    alphas: { plain: [0.18, 0.18, 0.13, 0.16], hero: [0.26, 0.20, 0.18, 0.22], glass: [0.30, 0.24, 0.22, 0.26], rank: [0.30, 0.24, 0.24, 0.26, 0.22] },
    heroCard: ['#d1fae5', '#ccfbf1', '#a7f3d0'],
    heroGlow: ['rgba(255,255,255,0.72)', 'rgba(16,185,129,0.16)', 'rgba(6,182,212,0.14)'],
    heroShine: 'rgba(20,184,166,0.35)',
    heroShadow: 'rgba(16, 185, 129, 0.13)',
  },
  {
    key: 'sakura', name: '樱粉', nav: '#fdf1f6', accent: 'rose',
    // 选择器里的代表色（两格渐变）——nav 那种近白色做色块 6 个包看着一样，不能用
    sw: ['#f7a8c6', '#f7a2b0'],
    fogs: [[236, 72, 153], [244, 63, 94], [217, 70, 239], [251, 146, 60]],

    base: ['#fceaf3', '#fae4ef', '#fbe6f0', '#fceaf3'],
    heroBase: null,
    alphas: { plain: [0.16, 0.16, 0.12, 0.11], hero: [0.24, 0.18, 0.16, 0.15], glass: [0.28, 0.22, 0.20, 0.18], rank: [0.28, 0.22, 0.22, 0.18, 0.16] },
    heroCard: ['#fce7f3', '#fbd0e4', '#fbcfe8'],
    heroGlow: ['rgba(255,255,255,0.72)', 'rgba(236,72,153,0.16)', 'rgba(168,85,247,0.12)'],
    heroShine: 'rgba(244,63,94,0.32)',
    heroShadow: 'rgba(236, 72, 153, 0.12)',
  },
  {
    key: 'sand', name: '暖砂', nav: '#fbf5ec', accent: 'amber',
    // 选择器里的代表色（两格渐变）——nav 那种近白色做色块 6 个包看着一样，不能用
    sw: ['#f8cf8a', '#f8b98a'],
    fogs: [[245, 158, 11], [249, 115, 22], [234, 179, 8], [244, 114, 182]],

    base: ['#faf1e2', '#f9eede', '#f9efe0', '#faf1e2'],
    heroBase: null,
    // 暖色明度高，同样的 alpha 会比蓝色亮得多 —— 四团统一压低一档，否则整页发黄
    alphas: { plain: [0.14, 0.14, 0.10, 0.10], hero: [0.20, 0.16, 0.14, 0.12], glass: [0.24, 0.20, 0.18, 0.16], rank: [0.24, 0.20, 0.18, 0.16, 0.14] },
    heroCard: ['#fef3c7', '#fed7aa', '#fde68a'],
    heroGlow: ['rgba(255,255,255,0.74)', 'rgba(249,115,22,0.16)', 'rgba(245,158,11,0.14)'],
    heroShine: 'rgba(249,115,22,0.32)',
    heroShadow: 'rgba(245, 158, 11, 0.13)',
  },
  {
    key: 'graphite', name: '石墨', nav: '#f2f5f9', accent: 'slate',
    // 选择器里的代表色（两格渐变）——nav 那种近白色做色块 6 个包看着一样，不能用
    sw: ['#c3ccd8', '#aebacb'],
    // 无彩色倾向：给「不喜欢彩色底」的人。饱和度压到最低但不能为 0 ——
    // 全灰底叠玻璃会变成一块水泥，留一点冷灰蓝才透得出层次。
    fogs: [[100, 116, 139], [148, 163, 184], [71, 85, 105], [148, 163, 184]],

    base: ['#eef2f7', '#eaf0f6', '#ecf1f6', '#eef2f7'],
    heroBase: null,
    alphas: { plain: [0.18, 0.18, 0.13, 0.14], hero: [0.26, 0.20, 0.18, 0.18], glass: [0.30, 0.24, 0.22, 0.22], rank: [0.30, 0.24, 0.24, 0.22, 0.20] },
    heroCard: ['#e2e8f0', '#dbe3ee', '#cbd5e1'],
    heroGlow: ['rgba(255,255,255,0.70)', 'rgba(100,116,139,0.16)', 'rgba(148,163,184,0.14)'],
    heroShine: 'rgba(148,163,184,0.35)',
    heroShadow: 'rgba(100, 116, 139, 0.13)',
  },
];

// ============================================================
// 强调色阶（6 套 —— 与 6 个主题包**一一对应**）
//
// ⚠️ 强调色**不再是用户独立可选项**（2026-10-06 按小江同学要求改成绑定）：
//    每个主题包声明自己的 `accent`，选主题 = 底色 + 首页 Hero + 强调色一起定。
//    所以这里**必须**与 PACKS 用到的 accent 一一对上，多一个就是死代码
//    （verify 脚本会报「有未被任何主题包引用的色阶」）。
//
//    这个改动顺手消掉了一整类问题：以前"薄荷底 + 玫红按钮"是能配出来的，
//    网站 theme.js 的注释里也记过同一件事（两处互相牵制、用户以为主题色没生效）。
//    绑死之后不存在这种组合了。
//
// 全部取自 Tailwind 同一套色阶（现有 --brand #3b82f6 就是 blue-500、
// --brand-soft #dbeafe 就是 blue-100 —— 小程序的品牌色阶本来就是 Tailwind blue）。
// 所以每套只需声明「家族 + 层级」，色阶内部的一致性由 Tailwind 保证，
// 不自己调明度（自己调必然出现某色的按钮比别人重一档）。
//
// 层级语义（沿用现状，不要动）：
//   brand      500 档 → 渐变起点、图标底、边框强调
//   brand-deep 600 档 → 浅底上的文字（必须 ≥4.5:1）
//   brand-800  深玻璃卡暗端（只用于 rgba，故存 rgb 三元组）
//   companion  相邻色相 600 档 → 主卡渐变尾端那道「青」。
//              原配方是 蓝600 → 蓝500 → 青600（色相 221→217→192，往青偏 25°），
//              换色后要维持这个「往相邻色相偏」的关系，否则卡片会变成单色死板渐变。
//              石墨那套是例外：它整族无彩色，companion 取同族的更深一档，
//              让主卡变成一条石墨渐变（刻意不掺色相）。
//
// ⚠️ 琥珀 / 松绿 与语义色 --amber / --success 接近，选中时会出现
//    「主色」和「警告色/成功色」同色的情况（网站那边也有同样的问题）。
//    这里把琥珀压到 700 档（#b45309）拉开一点，但没法彻底消除 ——
//    考虑到 dashboard 是唯一用语义色的页、与按钮场景基本不重叠，可接受。
//
// 已下线的两套（别再捡回来，除非同时有主题包用它）：
//   sky 天青 —— 色相 199° 只比湖蓝 217° 差 18°，两块色卡并排几乎分不出来（截图确认）。
//   lime 青柠 / indigo 靛蓝 —— 绑定之后没有主题包需要它们；靛蓝另有一条：
//     与湖蓝只差 22°，网站自己就是为这个理由把 #6366f1 从主题色里删掉的。
// ============================================================
const ACCENTS = [
  {
    key: 'blue', name: '湖蓝', brand: '#3b82f6', brandRgb: '59, 130, 246',
    deep: '#2563eb', deepRgb: '37, 99, 235', r800: '30, 64, 175',
    r900: '#1e3a8a', r400: '#60a5fa', r400Rgb: '96, 165, 250', r300: '#93c5fd',
    soft: '#dbeafe', tint: '#eff6ff', companion: '8, 145, 178', companionHex: '#0891b2',
  },
  {
    key: 'violet', name: '紫罗兰', brand: '#8b5cf6', brandRgb: '139, 92, 246',
    deep: '#7c3aed', deepRgb: '124, 58, 237', r800: '91, 33, 182',
    r900: '#4c1d95', r400: '#a78bfa', r400Rgb: '167, 139, 250', r300: '#c4b5fd',
    soft: '#ede9fe', tint: '#f5f3ff', companion: '79, 70, 229', companionHex: '#4f46e5',
  },
  {
    // 「石墨」主题的强调色。**刻意用无彩色**：这个主题是给「不喜欢彩色底」的人准备的，
    // 若配一个靛蓝/青柠的按钮，底色在说不想要颜色、控件却在喊，自相矛盾。
    // 对比度：白字压 #64748b 是 4.76:1（AA 正文达标）、#475569 是 7.38:1。
    key: 'slate', name: '石墨', brand: '#64748b', brandRgb: '100, 116, 139',
    deep: '#475569', deepRgb: '71, 85, 105', r800: '30, 41, 59',
    r900: '#0f172a', r400: '#94a3b8', r400Rgb: '148, 163, 184', r300: '#cbd5e1',
    soft: '#f1f5f9', tint: '#f8fafc', companion: '51, 65, 85', companionHex: '#334155',
  },
  {
    // ⚠️ 取 600 档而不是 500：emerald-500 白字压上去只有 2.54:1，
    //    连「UI 组件 ≥3:1」这条底线都不到（按钮上的字读不清）。600 档是 3.77:1。
    key: 'emerald', name: '松绿', brand: '#059669', brandRgb: '5, 150, 105',
    deep: '#047857', deepRgb: '4, 120, 87', r800: '6, 95, 70',
    r900: '#064e3b', r400: '#34d399', r400Rgb: '52, 211, 153', r300: '#6ee7b7',
    soft: '#d1fae5', tint: '#ecfdf5', companion: '15, 118, 110', companionHex: '#0f766e',
  },
  {
    // ⚠️ 取 700 档：amber-600 白字 3.19:1、压暖砂页面底只有 2.84:1（低于 3:1 底线）。
    //    700 档是 4.70:1，既过 UI 底线也过正文 AA。
    key: 'amber', name: '琥珀', brand: '#b45309', brandRgb: '180, 83, 9',
    deep: '#92400e', deepRgb: '146, 64, 14', r800: '120, 53, 15',
    r900: '#451a03', r400: '#fbbf24', r400Rgb: '251, 191, 36', r300: '#fcd34d',
    soft: '#fef3c7', tint: '#fffbeb', companion: '194, 65, 12', companionHex: '#c2410c',
  },
  {
    key: 'rose', name: '玫红', brand: '#e11d48', brandRgb: '225, 29, 72',
    deep: '#be123c', deepRgb: '190, 18, 60', r800: '159, 18, 57',
    r900: '#881337', r400: '#fb7185', r400Rgb: '251, 113, 133', r300: '#fda4af',
    soft: '#ffe4e6', tint: '#fff1f2', companion: '219, 39, 119', companionHex: '#db2777',
  },
];

/**
 * 默认主题包。模板里的 DEFAULT_PACK 与这里同源，改一处即可 ——
 * 写成两个字面量迟早会漂移。
 */
const DEFAULT_PACK = 'lake';

/** 默认主题包绑定的强调色。page{} 的兜底色值要用它，**不能写 ACCENTS[0]**：
 *  绑定关系改了之后「数组第 0 个」与「默认主题包用的那个」未必还是同一个。 */
const DEF_ACCENT = ACCENTS.find((a) => a.key === (PACKS.find((x) => x.key === DEFAULT_PACK) || {}).accent) || ACCENTS[0];

// ------------------------------------------------------------ 生成 background

function fogLines(pack, kind) {
  const r = RECIPES[kind];
  // 每种配方用哪一组色相：预算时按配方显式给（fogsBy），没给就共用 fogs。
  // 「湖蓝」必须按配方分给 —— 它的四组现状值本来就不完全一样
  // （首页/玻璃页的第 1、3 团是 59,130,246；实色白卡页是 37,99,235 / 14,165,233）。
  const colors = (pack.fogsBy && pack.fogsBy[kind]) || pack.fogs;
  const alphas = pack.alphas[kind];
  const out = [];
  for (let i = 0; i < r.pos.length; i++) {
    // ⚠️ 这里要 clamp 不能取模：排行榜有 5 团雾而色相只给 4 个，
    //    第 5 团要**延续第 4 团**的色（现状就是 13,148,136 的第二个落点）。
    //    取模会把它变成第 1 团的蓝，整页右下角就多一块不该有的蓝。
    const c = colors[Math.min(i, colors.length - 1)];
    const a = alphas[i];
    out.push(`  radial-gradient(${r.size[i]} at ${r.pos[i]}, rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a.toFixed(2)}), transparent ${r.stop[i]})`);
  }
  const base = (kind === 'hero' && pack.heroBase) ? pack.heroBase : pack.base;
  out.push(`  linear-gradient(${r.angle}, ${base[0]} 0%, ${base[1]} 38%, ${base[2]} 68%, ${base[3]} 100%)`);
  return out;
}

function bg(kind, pack) {
  return `--bg-${kind}:\n${fogLines(pack, kind).join(',\n')};`;
}

/** 一个主题包的完整变量体（主题类与 page 兜底共用，避免两处写不一） */
function packBody(pack, indent) {
  const pad = ' '.repeat(indent);
  const lines = [`--bg: ${pack.base[0]};`];
  for (const kind of ['plain', 'hero', 'glass', 'rank']) lines.push(bg(kind, pack));
  lines.push(`--hero-card: linear-gradient(135deg, ${pack.heroCard[0]}, ${pack.heroCard[1]} 44%, ${pack.heroCard[2]});`);
  lines.push(`--hero-glow-1: ${pack.heroGlow[0]};`);
  lines.push(`--hero-glow-2: ${pack.heroGlow[1]};`);
  lines.push(`--hero-glow-3: ${pack.heroGlow[2]};`);
  lines.push(`--hero-shine: ${pack.heroShine};`);
  lines.push(`--hero-shadow: ${pack.heroShadow};`);
  return lines.join('\n').split('\n').map((l) => pad + l).join('\n');
}

// ------------------------------------------------------------ 生成 wxss 块

function buildWxssBlock() {
  const L = [];
  const P = (s) => L.push(s);

  P('');
  P('/* ============================================================');
  P('   主题系统 · 主题包（页面底色）与强调色阶');
  P('');
  P('   ⚠️ 这一段是**脚本生成**的（scripts/gen-mp-theme.cjs），不要手改 ——');
  P('      手改下次重新生成会被覆盖。要改色值请改脚本里的 PACKS / ACCENTS。');
  P('');
  P('   挂法：页面根容器同时挂一个 mp-bg-* 和一个 mp-ac-*，例如');
  P('     <view class="st {{bg}} {{ac}}">');
  P('   CSS 变量沿 DOM 继承，页面内一句 var(--bg-plain) / var(--brand) 就跟着变。');
  P('');
  P('   为什么不写在 page{} 里：page 选择器匹配不到运行时变化，');
  P('   改 page 的变量等于全站重启；而且 page 自己的 background 只会读到它自己那层的值，');
  P('   子元素覆盖不了。所以主题只能挂在页面根容器上。');
  P('   ============================================================ */');
  P('');

  P('/* ---------- 默认值兜底：没有挂主题类时（登录页、或某个页面忘了挂）也要是「湖蓝」 ---------- */');
  P('/* 把默认主题（湖蓝）整份铺在 page{} 上，而不是只给品牌色阶：');
  P('   这样「主题类还没挂上」的那一帧渲染出来就是默认主题的样子，');
  P('   选了其他主题的用户最坏也只是闪一下湖蓝，不会闪成白底或没有底色。 */');
  P('page {');
  P(`  --brand: ${DEF_ACCENT.brand};`);
  P(`  --brand-rgb: ${DEF_ACCENT.brandRgb};`);
  P(`  --brand-deep: ${DEF_ACCENT.deep};`);
  P(`  --brand-deep-rgb: ${DEF_ACCENT.deepRgb};`);
  P(`  --brand-800-rgb: ${DEF_ACCENT.r800};`);
  P(`  --brand-900: ${DEF_ACCENT.r900};`);
  P(`  --brand-400: ${DEF_ACCENT.r400};`);
  P(`  --brand-400-rgb: ${DEF_ACCENT.r400Rgb};`);
  P(`  --brand-300: ${DEF_ACCENT.r300};`);
  P(`  --brand-soft: ${DEF_ACCENT.soft};`);
  P(`  --brand-tint: ${DEF_ACCENT.tint};`);
  P(`  --brand-2: ${DEF_ACCENT.companionHex};`);
  P(`  --brand-2-rgb: ${DEF_ACCENT.companion};`);
  P(`  --brand-12: rgba(${DEF_ACCENT.brandRgb}, 0.12);`);
  P(packBody(PACKS[0], 2));
  P('}');
  P('');
  P('/* ⚠️ page 自己的背景必须是**中性**的：它读不到挂在下层的主题类，');
  P('   若这里留着蓝色光晕，选了樱粉底时页面最外围会渗出一圈蓝。');
  P('   顶部的光晕改由 --bg-plain / --bg-glass 的第 1 团雾承担。 */');
  P('page {');
  P('  background: var(--bg);');
  P('}');
  P('');

  P('/* ============ 主题包 · 页面底色 ============');
  P('   每个包给 4 种配方，页面按自己需要挑（末尾都带字面量兜底，变量没生效也不会变白）：');
  P('     --bg-plain  淡版 → 实色白卡页（badges / exam / reader / trans …）');
  P('     --bg-hero   中版 → 首页（Hero 是浅色块，底太重会把它压下去）');
  P('     --bg-glass  浓版 → 玻璃卡页（me / settings / course / tasks / practice / vocab）');
  P('     --bg-rank   浓版 + rpx 固定落点 → 排行榜（高度随行数变，百分比落点会飘）');
  P('',
  );
  P('   另外每个包还带 hero-* 一组：首页 Hero 的底渐变 / 三团内光 / 顶部高光带。');
  P('   首页原来把 --hero-glow-* 写在 .home 里 —— 那是页面 wxss，加载在 app.wxss 之后，');
  P('   同权重下会盖掉这里的值，所以那三行已经删掉，改由主题包统一提供。');
  P('   ============================================ */');
  P('');

  for (const p of PACKS) {
    P(`/* ---- ${p.name}（${p.key}）---- 导航栏/窗口兜底色 ${p.nav} */`);
    P(`.mp-bg-${p.key} {`);
    P(packBody(p, 2));
    P('}');
    P('');
  }

  P('/* ============ 强调色阶（7 套）============');
  P('   与主题包**正交**：换底不动按钮色，换按钮色不动底。');
  P('   这是刻意的 —— 网站那边把「欢迎区配色」和「主题色」做成了两个独立旋钮，');
  P('   结果两处互相牵制，用户换了主题色发现欢迎区跟着变，以为没生效。');
  P('   这里的分工是死的：mp-bg-* 只管底，mp-ac-* 只管控件。');
  P('   ============================================ */');
  P('');

  for (const a of ACCENTS) {
  P(`/* ---- ${a.name}（${a.key}）----`);
  P(`   ⚠️ 这一族是「Tailwind 同族同层级」，不要单独调某一个值的明度：`);
  P(`      换个色若手动调深一档，按钮会突然比别人重，整站视觉重量就不齐了。 */`);
  P(`.mp-ac-${a.key} {`);
  P(`  --brand: ${a.brand};`);
  P(`  --brand-rgb: ${a.brandRgb};`);
  P(`  --brand-deep: ${a.deep};`);
  P(`  --brand-deep-rgb: ${a.deepRgb};`);
  P(`  --brand-800-rgb: ${a.r800};`);
  P(`  --brand-900: ${a.r900};`);
  P(`  --brand-400: ${a.r400};`);
  P(`  --brand-400-rgb: ${a.r400Rgb};`);
  P(`  --brand-300: ${a.r300};`);
  P(`  --brand-soft: ${a.soft};`);
  P(`  --brand-tint: ${a.tint};`);
  P(`  /* --brand-2 是主卡渐变尾端那道「相邻色相」（原配方是青 #0891b2）。`);
  P(`     两个都要：hex 给 solid background，rgb 给 rgba()。 */`);
  P(`  --brand-2: ${a.companionHex};`);
  P(`  --brand-2-rgb: ${a.companion};`);
  P(`  /* ⚠️ --brand-12 必须在这一层重写，不能只在 page{} 里写一次。`);
  P(`     CSS 自定义属性在**声明它的那一层**就把值算死了：`);
  P(`     page 里那句用的是 page 自己的 --brand-rgb，子孙即使覆盖了 --brand-rgb，`);
  P(`     继承下来的 --brand-12 也不会重算 —— 表现是「换了强调色，图标底板还是一片蓝」。 */`);
  P(`  --brand-12: rgba(${a.brandRgb}, 0.12);`);
  P('}');
  P('');
}

  P('/* ---------- 语义色中跟着品牌色走的那几个（状态色不在此列，状态色是固定语义） ---------- */');
  P('/* --brand-12 的最终值在各自的 .mp-ac-* 里（见上面那条注释，必须跟 --brand-rgb 同层）。 */');
  P('');
  P('/* ---------- 卡片表面（后续批次再开放给用户调，这里先集中成一个变量） ---------- */');
  P('page {');
  P('  --card-face: rgba(255, 255, 255, 0.82);');
  P('}');
  P('');
  P('/* ---------- 已下线：--soft-page（2026-10-06） ---------- */');
  P('/* 它是旧的「全站唯一定义」的底雾变量，现已拆成上面 6 套主题包 × 4 档。');
  P('   各页面原本写 background: var(--soft-page, #eef5fa)，已全部换成 var(--bg-plain, #eef5fa)，');
  P('   代码里对 --soft-page 的引用数已归零（只剩注释里的提及），定义也随之下线。');
  P('   ⚠️ 若以后要恢复它，别写成「值是 var(--bg-plain)」的别名 ——');
  P('      变量的值里再嵌 var() 这个构造在本项目已有明确记录（app.wxss 的旧注），');
  P('      小程序 WebView 支持参差，一律走字面值。 */');

  return L.join('\n');
}

// ------------------------------------------------------------ 生成 theme.js

function buildThemeJs() {
  // 强调色与主题包绑定之后，theme.js 只需要一张表（主题包），
  // 每张表项把「它绑定的强调色 key + hex」一起带上。
  // hex 是给设置页画色点用的 —— JS 读不到 wxss，色值必须在生成时带过来。
  const accentByKey = {};
  for (const a of ACCENTS) accentByKey[a.key] = a;

  // 双向校验，两边任一不齐就直接**报错退出**，不要生成出一份能跑但配错色的文件。
  const unknown = PACKS.filter((p) => !accentByKey[p.accent]).map((p) => p.key + '→' + p.accent);
  if (unknown.length) throw new Error('主题包绑定了不存在的强调色：' + unknown.join('、'));
  const used = {};
  for (const p of PACKS) used[p.accent] = 1;
  const orphan = ACCENTS.filter((a) => !used[a.key]).map((a) => a.key);
  if (orphan.length) throw new Error('ACCENTS 里有没被任何主题包引用的色阶（死代码）：' + orphan.join('、'));

  const packList = PACKS.map((p) => {
    const a = accentByKey[p.accent];
    return `  { key: '${p.key}', name: '${p.name}', nav: '${p.nav}', accent: '${a.key}', accentHex: '${a.brand}', sw: ['${p.sw[0]}', '${p.sw[1]}'] },`;
  }).join('\n');

  return `/**
 * 主题（外观）偏好 —— 主题包（**强调色已绑定在主题包里**）
 *
 * 一个主题包同时决定三样：页面底色、首页晨光卡、强调色（按钮/图标/选中态）。
 * 用户只挑一次，不能单独调强调色 —— 这是刻意的：
 *   分开两个旋钮时能配出「薄荷底 + 玫红按钮」这种互相打架的组合，
 *   网站 theme.js 里也记过同一类问题（两处互相牵制、用户以为主题色没生效）。
 * 代价是少一点自由度；要加回来就得同时接受"配丑"的可能性。
 *
 * 与 utils/prefs.js 的分工（这条界线别越）：
 *   prefs   = 学习偏好（震动、目标日期）→ 上云，两端共享
 *   theme   = 纯装饰性外观            → 只存本机 storage
 * 理由与 utils/iconStyle.js 完全一致：装饰性偏好各人各爱，不值得占两端 user-data 配额，
 * 也不值得为它多打一次接口。代价是换设备要重选一次，对装饰性偏好可以接受。
 *
 * ⚠️ 不要把它写进 user-data 的 gradientBg / heroTheme 那几个字段：
 *   两端 key 空间不等价（网站有视频壁纸、小程序没有；小程序有图标样式、网站没有），
 *   互相写回必然出现「我这边选的东西在那边变成非法值」。
 *   需要的话只能**只读不写**地拿网站的值做首次默认。
 *
 * ⚠️ 色值必须与 app.wxss 里的 .mp-bg-* / .mp-ac-* 保持一致。
 *    CSS 变量 JS 读不到，导航栏与窗口底色只能走下面这张表 ——
 *    改了 wxss 忘了改这里，表现是「页面底色变了、顶部导航栏还留着旧色」。
 *    两处都由 scripts/gen-mp-theme.cjs 生成，别手改。
 */

const KEY_BG = 'mp_theme_bg';

/**
 * 主题包。
 *   nav        原生导航栏与窗口的兜底底色（取自各包底渐变的首格）
 *   accent     绑定的强调色 key（= app.wxss 里的 .mp-ac-<key>）
 *   accentHex  该强调色的 500 档，给设置页画色点用（与 --brand 一致）
 *   sw         选择器色卡用的两个代表色（底色那六个值都是近白色，当色卡看不清）
 */
const PACKS = [
${packList}
];

const DEFAULT_PACK = '${DEFAULT_PACK}';

function read(k, valid, fallback) {
  let v = '';
  try { v = wx.getStorageSync(k) || ''; } catch (e) { v = ''; }
  return valid.some(function (o) { return o.key === v; }) ? v : fallback;
}

/** 当前主题包 key（老用户没设过 → 默认，非法值也回退默认） */
function pack() {
  return read(KEY_BG, PACKS, DEFAULT_PACK);
}

/** 取主题包条目（带兜底，永远返回一个有效项） */
function meta(key) {
  const hit = PACKS.find(function (o) { return o.key === key; });
  return hit || PACKS.find(function (o) { return o.key === DEFAULT_PACK; }) || PACKS[0];
}

/** 当前主题包绑定的强调色 key */
function accent() {
  return meta(pack()).accent;
}

/**
 * 给页面根容器用的 class 串，形如 'mp-bg-lake mp-ac-blue'。
 * 强调色那半截由主题包决定，不再是独立偏好。
 * 同步读 storage —— 页面在 onLoad 里就要拿到，晚一帧就会先渲染旧主题再跳变。
 */
function classes() {
  const p = meta(pack());
  return 'mp-bg-' + p.key + ' mp-ac-' + p.accent;
}

/**
 * 同步导航栏与窗口底色。
 *
 * 这两句是「只做页面底色」时最容易漏、也最扎眼的地方：
 *   · setNavigationBarColor —— 原生导航栏的页面（course / practice / tasks …）
 *     顶部会留一条旧色，像没改干净；
 *   · setBackgroundColor    —— 下拉过头、或滚到尽头时露出的窗口底色，默认是白的。
 * 三样（含 wxss 变量）都跟着变，切换才看不出接缝。
 *
 * ⚠️ 这两句浏览器预览测不出来，只有真机能看。别在预览里过了就当修好了。
 */
function applyShell() {
  const p = meta(pack());
  try {
    wx.setNavigationBarColor({
      frontColor: '#000000',
      backgroundColor: p.nav,
      animation: { duration: 0, timingFunc: 'linear' },
    });
  } catch (e) { /* 老基础库或非页面上下文，跳过 */ }
  try {
    wx.setBackgroundColor({
      backgroundColor: p.nav,
      backgroundColorTop: p.nav,
      backgroundColorBottom: p.nav,
    });
  } catch (e) { /* 同上 */ }
}

/**
 * 把主题挂到一个页面实例上。**每个页面都要在自己的 onLoad / onShow 里调一次。**
 *
 *   onLoad()  { theme.attach(this); ... }
 *   onShow()  { theme.attach(this); ... }
 *
 * 为什么是显式调用，而不是做成 Behavior 让页面 \`behaviors: [themeBehavior]\`：
 *   试过 Behavior，**不生效**。原因在文档里：\`Page\` 构造器「只能使用数据、简单生命周期
 *   和事件响应函数」，behaviors 是照 \`Component\` 的规则来的 ——
 *   而 Behavior 的**顶层不认页面生命周期**（顶层只有 created/attached 这类组件生命周期，
 *   页面生命周期要放进 \`methods\`）。写在顶层的 onLoad/onShow 会被**静默忽略**：
 *   不报错、不提示，\`tk\` 一直是空串，表现就是「只有手动 setData 过的那一页能变色」。
 *   而且就算挪进 methods，还要赌「behavior 的 onLoad 与页面自己的 onLoad 谁生效」——
 *   本项目 20 个页面**每个都有自己的 onLoad**，赌不起。
 *   显式调用没有任何不确定：onLoad 一定会执行，setData 一定会生效。
 *
 * ⚠️ 新增页面时**必须**补上这两处调用，否则那一页会停在默认主题上。
 *    scripts/verify-mp-theme.cjs 里有一条机器检查专门盯这件事。
 *
 * onLoad 与 onShow 都要挂，各管一段：
 *   onLoad  —— 保证首帧就是对的（onLoad 早于首次渲染）
 *   onShow  —— 保证「在设置页改完主题、返回本页」时能刷新（页面被缓存时 onLoad 不再跑）
 * 重复调用是安全的：class 串没变就不会 setData。
 */
function attach(page) {
  if (!page || typeof page.setData !== 'function') return;
  const tk = classes();
  if (!page.data || page.data.tk !== tk) page.setData({ tk: tk });
  applyShell();
}

/**
 * 改主题。返回新的 class 串 —— 强调色是跟着主题包走的，所以这里一并换掉。
 * 调用方 setData 到根容器的 {{tk}} 上即可，底色与控件色同时变。
 */
function setPack(key) {
  const k = meta(key).key;
  try { wx.setStorageSync(KEY_BG, k); } catch (e) { /* 存不下本次会话也生效 */ }
  applyShell();
  return classes();
}

/**
 * 给设置页渲染选项用。带上 accentHex ——
 * 绑定之后色卡是唯一能看到「这套主题的强调色是什么」的地方，
 * 塞进卡片里比再加一行更好。sw 是底色代表色（底色六个值都是近白，当色卡看不清）。
 */
function packOptions() {
  return PACKS.map(function (o) {
    return { key: o.key, name: o.name, nav: o.nav, accent: o.accent, accentHex: o.accentHex, sw: o.sw };
  });
}

/** 恢复默认（设置页的「恢复默认外观」用）。强调色不用单独重置 —— 它跟着主题包 */
function reset() {
  try { wx.setStorageSync(KEY_BG, DEFAULT_PACK); } catch (e) { /* 忽略 */ }
  applyShell();
  return classes();
}

module.exports = {
  PACKS, DEFAULT_PACK,
  /** 本模块占用的 storage 键。设置页「清除本地缓存」的白名单要带上它，
   *  否则清一次缓存外观就被重置 —— 用户会觉得「我设的东西丢了」。 */
  STORAGE_KEYS: [KEY_BG],
  pack, accent, classes, applyShell, attach, setPack,
  packOptions, reset,
};
`;
}

// ------------------------------------------------------------ 落地

function main() {
  const MARK = '/* ===== 主题系统 · 由 scripts/gen-mp-theme.cjs 生成 ===== */';
  const block = buildWxssBlock();
  const src = fs.readFileSync(WXSS, 'utf8');

  // 幂等：重复运行不叠加。
  // 锚点用 MARK 本身，不要再手写一遍段落首行 —— 之前那版就是两个字面量的等号数量
  // 对不上，indexOf 返回 -1、切了个寂寞，于是每运行一次就多复制一份整段。
  const cut = src.indexOf(MARK);
  const base = cut >= 0 ? src.slice(0, cut) : src;

  fs.writeFileSync(WXSS, base.replace(/\s*$/, '\n') + '\n' + MARK + '\n' + block + '\n', 'utf8');
  fs.writeFileSync(THEME_JS, buildThemeJs(), 'utf8');

  console.log('app.wxss  ->', fs.statSync(WXSS).size, 'bytes');
  console.log('theme.js  ->', fs.statSync(THEME_JS).size, 'bytes');
}

main();

/**
 * 强调色可用性审计 —— 「用强调色的那些控件」在 6 套主题下逐项算对比度
 *
 * 为什么现在才做：强调色绑到主题包之前它是**死的蓝**，控件为蓝调过就够了。
 * 现在它会真的变，那些承重组合（白字压强调色底、强调色文字压浅色底…）
 * 就必须逐套验一遍 —— 靠肉眼看 6 套配色会漏，靠算不会。
 *
 * 判据（WCAG 2.1）：
 *   4.5:1  正文（<14px 或非粗体）      —— .btn 是 28rpx/600，按正文算，取 4.5
 *   3.0:1  大字（≥18.66px 或 ≥14px 粗体）与 UI 组件/图形（图标、边框、选中态）
 *   1.15   非 WCAG 项：浅色块压在同色系浅底上「还看不看得出来」的经验下限
 *
 * 数据源：直接读生成脚本里的 ACCENTS / PACKS —— 不另抄一份，避免验的和跑的不是同一份。
 */
const fs = require('fs');
const path = require('path');

const GEN = path.join(__dirname, 'gen-mp-theme.cjs');
const src = fs.readFileSync(GEN, 'utf8');

// 从生成脚本里抠出 ACCENTS / PACKS（用 eval 取，保证与生成时同一份数据）
function grab(constName) {
  const start = src.indexOf('const ' + constName + ' = [');
  if (start < 0) throw new Error('取不到 ' + constName);
  let i = src.indexOf('[', start);
  let depth = 0;
  for (let j = i; j < src.length; j++) {
    if (src[j] === '[') depth++;
    else if (src[j] === ']') { depth--; if (depth === 0) return eval(src.slice(i, j + 1).replace(/\/\/[^\n]*/g, '')); }
  }
  throw new Error(constName + ' 括号没配平');
}
const ACCENTS = grab('ACCENTS');
const PACKS = grab('PACKS');

// ---------------------------------------------------------------- 颜色工具
function toRgb(c) {
  if (Array.isArray(c)) return c;
  const s = String(c).trim();
  if (s.startsWith('#')) {
    let h = s.slice(1);
    if (h.length === 3) h = h.split('').map((x) => x + x).join('');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  const m = /rgba?\(([^)]+)\)/.exec(s);
  if (m) return m[1].split(',').slice(0, 3).map((x) => Number(x.trim()));
  // 也接受裸的 "59, 130, 246" —— ACCENTS 里的 *Rgb 字段就是这个形态
  const bare = /^\s*\d+\s*,\s*\d+\s*,\s*\d+\s*$/.test(s);
  if (bare) return s.split(',').map((x) => Number(x.trim()));
  throw new Error('认不出的颜色: ' + s);
}
function lum(c) {
  const [r, g, b] = toRgb(c).map((v) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(a, b) {
  const l1 = lum(a), l2 = lum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
/** 半透明色压在不透明底上的实际显示色 */
function over(fg, alpha, bg) {
  const f = toRgb(fg), b = toRgb(bg);
  return [0, 1, 2].map((i) => Math.round(f[i] * alpha + b[i] * (1 - alpha)));
}
const f2 = (n) => n.toFixed(2);

// ---------------------------------------------------------------- 承重组合
// 每条都对应一个真实控件（注释里写明是哪个），不是凑数
const CHECKS = [
  { name: '白字 / btn 主色底', fg: '#ffffff', bgOf: (a) => a.brand, min: 4.5, why: '.btn-primary' },
  { name: '白字 / 主色深一档底', fg: '#ffffff', bgOf: (a) => a.deep, min: 4.5, why: '深色主卡上的按钮' },
  { name: '主色深字 / brand-soft 底', fg: (a) => a.deep, bgOf: (a) => a.soft, min: 4.5, why: '胶囊标签 / .st-mini / 禁用按钮' },
  { name: '主色深字 / brand-tint 底', fg: (a) => a.deep, bgOf: (a) => a.tint, min: 4.5, why: '浅底列表行 / 选中行' },
  { name: '主色 / 白色卡面', fg: (a) => a.brand, bgOf: () => '#ffffff', min: 3.0, why: '图标、选中边框、链接' },
  { name: '主色深字 / 白色卡面', fg: (a) => a.deep, bgOf: () => '#ffffff', min: 4.5, why: '正文里的强调文字' },
  { name: '主色 / 页面底色', fg: (a) => a.brand, bgOf: (a, p) => p.bgBase, min: 3.0, why: '选中态描边、进度条' },
  { name: '主色深字 / 页面底色', fg: (a) => a.deep, bgOf: (a, p) => p.bgBase, min: 4.5, why: '页面上的强调文字' },
  {
    name: '主色图标 / 12%主色底',
    fg: (a) => a.brand,
    bgOf: (a) => over(a.brandRgb, 0.12, '#ffffff'),
    min: 3.0,
    why: '--brand-12 图标容器里那个图标',
  },
];

// 各主题包的页面底色（取 --bg-plain 那条 linear-gradient 的首格）
const app = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'app.wxss'), 'utf8');
for (const p of PACKS) {
  const m = app.match(new RegExp('\\.mp-bg-' + p.key + '\\s*\\{[\\s\\S]*?--bg-plain:[\\s\\S]*?linear-gradient\\(168deg, (#[0-9a-f]{6})'));
  if (!m) throw new Error('取不到 ' + p.key + ' 的页面底色');
  p.bgBase = m[1];
}

const byKey = {};
for (const a of ACCENTS) byKey[a.key] = a;

// ---------------------------------------------------------------- 打印
console.log('每套主题 = 底色（' + PACKS.map((p) => p.name).join(' / ') + '）+ 绑定的强调色\n');
console.log('组合'.padEnd(26) + '阈值  ' + PACKS.map((p) => p.name.padStart(7)).join('') + '   对应控件');
console.log('-'.repeat(26 + 6 + PACKS.length * 7 + 12));

let fails = [];
for (const c of CHECKS) {
  const row = [];
  for (const p of PACKS) {
    const a = byKey[p.accent];
    const fg = typeof c.fg === 'function' ? c.fg(a) : c.fg;
    const bg = c.bgOf(a, p);
    const r = ratio(fg, bg);
    const ok = r >= c.min;
    if (!ok) fails.push({ check: c.name, pack: p.name, accent: a.key, r: f2(r), min: c.min });
    row.push((ok ? ' ' : '✗') + f2(r).padStart(6));
  }
  console.log(c.name.padEnd(26) + c.min.toFixed(2) + '  ' + row.join('') + '   ' + c.why);
}

console.log("");

/**
 * 小程序主题化 · 机械迁移（默认 dry-run，加 --apply 才落盘）
 *
 * 做四件事：
 *   A. 把「页面各写各的底雾」换成 app.wxss 里的主题变量
 *   B. var(--soft-page, …) → var(--bg-plain, …)
 *   C. 把写死的品牌蓝换成变量（**只在注释外替换**）
 *   D. 首页 Hero 的底/光/高光/投影 换成主题包变量
 *
 * 必须先跑 dry-run 看报告 —— 这是批量改写，错了不好退（虽然 .bak-theme-* 还在）。
 */
const fs = require('fs');
const path = require('path');

const APPLY = process.argv.includes('--apply');
const MP = path.join(__dirname, '..', 'miniprogram');
const GEN_MARK = '/* ===== 主题系统 · 由 scripts/gen-mp-theme.cjs 生成 ===== */';

// ---------------------------------------------------------------- 工具

/** 把 wxss 拆成 [{ selector, body, start, end, depth }] */
function parseRules(src) {
  const rules = [];
  let i = 0;
  let depth = 0;
  let selStart = 0;
  let bodyStart = -1;
  const stack = [];
  while (i < src.length) {
    const c = src[i];
    if (c === '{') {
      // 选择器要先把注释剥掉：文件开头的说明性注释块会被算进选择器里，
      // 于是 `.home {` 拿到的是「/* 一大段说明 */ .home」，跟 '.home' 比不相等、静默漏改。
      const sel = src.slice(selStart, i).replace(/\/\*[\s\S]*?\*\//g, '').trim().split('}').pop().trim();
      if (depth === 0) {
        bodyStart = i + 1;
        stack.push({ sel, bodyStart, depth: 0 });
      }
      depth++;
      i++;
      continue;
    }
    if (c === '}') {
      depth--;
      if (depth === 0 && stack.length) {
        const r = stack.pop();
        rules.push({ selector: r.sel, body: src.slice(r.bodyStart, i), start: r.bodyStart, end: i });
        selStart = i + 1;
      }
      i++;
      continue;
    }
    i++;
  }
  return rules;
}

/** 在 body 里找 background 的值区间（含多行，按括号配平找分号） */
function findBackground(body) {
  const m = /(^|\n)(\s*)background\s*:\s*/.exec(body);
  if (!m) return null;
  const valStart = m.index + m[0].length;
  let depth = 0;
  let j = valStart;
  while (j < body.length) {
    const c = body[j];
    if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === ';' && depth === 0) break;
    j++;
  }
  return { valStart, valEnd: j, value: body.slice(valStart, j), indent: m[2] };
}

/** 只对注释外的内容执行替换 */
function mapOutsideComments(src, fn) {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const open = src.indexOf('/*', i);
    if (open < 0) { out += fn(src.slice(i)); break; }
    const close = src.indexOf('*/', open + 2);
    if (close < 0) { out += fn(src.slice(i, open)) + src.slice(open); break; }
    out += fn(src.slice(i, open));
    out += src.slice(open, close + 2);   // 注释原样保留
    i = close + 2;
  }
  return out;
}

// ---------------------------------------------------------------- 品牌色映射

const BRAND_MAP = [
  [/\brgba\(\s*59\s*,\s*130\s*,\s*246\s*,/g, 'rgba(var(--brand-rgb),'],
  [/\brgba\(\s*37\s*,\s*99\s*,\s*235\s*,/g, 'rgba(var(--brand-deep-rgb),'],
  [/\brgba\(\s*30\s*,\s*64\s*,\s*175\s*,/g, 'rgba(var(--brand-800-rgb),'],
  [/\brgba\(\s*96\s*,\s*165\s*,\s*250\s*,/g, 'rgba(var(--brand-400-rgb),'],
  [/\brgba\(\s*8\s*,\s*145\s*,\s*178\s*,/g, 'rgba(var(--brand-2-rgb),'],
  // ⚠️ 14,165,233 是 --info（信息蓝）的 rgb。手写代码里只在 extension 两处出现，
  //    且都是「与品牌蓝配对的装饰渐变」而不是信息语义 —— 所以映射到 --brand-2。
  //    若以后有人真的要用信息蓝画面，必须写 var(--info)，别写 rgba 三元组。
  [/\brgba\(\s*14\s*,\s*165\s*,\s*233\s*,/g, 'rgba(var(--brand-2-rgb),'],
  [/#3b82f6\b/gi, 'var(--brand)'],
  [/#2563eb\b/gi, 'var(--brand-deep)'],
  [/#dbeafe\b/gi, 'var(--brand-soft)'],
  [/#eff6ff\b/gi, 'var(--brand-tint)'],
  [/#93c5fd\b/gi, 'var(--brand-300)'],
  [/#60a5fa\b/gi, 'var(--brand-400)'],
  [/#1e3a8a\b/gi, 'var(--brand-900)'],
  [/#0891b2\b/gi, 'var(--brand-2)'],
];

/**
 * ⚠️ 令牌定义行必须原地不动。
 *
 * 踩过的坑：第一版无脑替换，把 app.wxss 里
 *   --brand: #3b82f6;        换成  --brand: var(--brand);        ← 自引用，整个令牌失效
 *   --info-12: rgba(14,165,233,.12);  换成  rgba(var(--brand-2-rgb),…)  ← 信息蓝被改成品牌色
 * 两条都是「换个强调色，全站直接白屏/串色」级别的错误。
 *
 * 所以凡是「名字就是被替换的那个令牌」的定义行，一律跳过 ——
 * 它们本来就该是字面值，主题类（.mp-ac-*）在别处提供覆盖值。
 * 注意正则用 `\s*:` 收尾：`--brand-a30` 这种页面局部别名不会命中，仍会被正常替换。
 */
const TOKEN_DECL = /^[ \t]*--(?:brand|brand-deep|brand-soft|brand-tint|brand-300|brand-400|brand-900|brand-2|brand-rgb|brand-deep-rgb|brand-800-rgb|brand-2-rgb|brand-12|info|info-soft|info-ink|info-12)[ \t]*:[^;]*;/gm;

/** 把受保护的声明换成占位符 → 替换 → 再放回 */
function applyBrandMap(src) {
  const keep = [];
  const guarded = src.replace(TOKEN_DECL, (m) => {
    keep.push(m);
    return `\u0000K${keep.length - 1}\u0000`;
  });
  const mapped = mapOutsideComments(guarded, (s) => {
    let r = s;
    for (const [re, to] of BRAND_MAP) r = r.replace(re, to);
    return r;
  });
  return mapped.replace(/\u0000K(\d+)\u0000/g, (_, i) => keep[Number(i)]);
}

// ---------------------------------------------------------------- 页面配置

/**
 * 根容器背景要换成哪个变量。
 * bgVar 的兜底值取该页**现状那张底的近似纯色**（不是 `--bg-plain` 的 #eef5fa）：
 * 兜底只在「基础库解析不了多值变量」时生效，宁可退成一层对的浅底，也别退成整块白。
 */
const PAGE_BG = [
  { page: 'home', selector: '.home', bgVar: '--bg-hero', fallback: '#eaf2f9' },
  { page: 'me', selector: '.me', bgVar: '--bg-glass', fallback: '#eef5fa' },
  { page: 'settings', selector: '.st', bgVar: '--bg-glass', fallback: '#eef5fa' },
  { page: 'ranking', selector: '.rank-page', bgVar: '--bg-rank', fallback: '#eef5fa' },
  { page: 'course', selector: '.course', bgVar: '--bg-glass', fallback: '#eef5fa' },
  { page: 'practice', selector: '.practice', bgVar: '--bg-glass', fallback: '#eef5fa' },
  { page: 'tasks', selector: '.tasks', bgVar: '--bg-glass', fallback: '#eef5fa' },
  { page: 'vocab', selector: '.vocab', bgVar: '--bg-glass', fallback: '#eef5fa' },
];

// ---------------------------------------------------------------- 主流程

const report = [];
const changes = [];   // { file, before, after }

function plan(file, before, after, note) {
  changes.push({ file, before, after, note });
}

function rel(p) { return path.relative(path.join(__dirname, '..'), p).replace(/\\/g, '/'); }

/** A + B：页面底雾换成变量 */
function migrateBackgrounds() {
  for (const cfg of PAGE_BG) {
    const file = path.join(MP, 'pages', cfg.page, 'index.wxss');
    const src = fs.readFileSync(file, 'utf8');
    const rules = parseRules(src);

    // 收集要改的 background 区间（同一选择器可能有多条规则，比如 vocab 的玻璃改造段）
    const hits = [];
    for (const r of rules) {
      if (r.selector !== cfg.selector) continue;
      const bg = findBackground(r.body);
      if (!bg) continue;
      // 只换「多团雾」那种；已经是 var() 的交给 B 步
      if (!/radial-gradient/.test(bg.value)) continue;
      hits.push({ start: r.start + bg.valStart, end: r.start + bg.valEnd, value: bg.value });
    }
    for (const h of hits) {
      const indent = ' '.repeat(cfg.bgVar === '--bg-hero' ? 4 : 4);
      const next = `var(${cfg.bgVar}, ${cfg.fallback})`;
      plan(file, h.value, next, `${cfg.selector} 底雾 → ${cfg.bgVar}`);
      changes[changes.length - 1].span = h;
    }

    // 从后往前替换，避免位移
    if (APPLY) {
      let out = src;
      hits.sort((a, b) => b.start - a.start);
      for (const h of hits) {
        out = out.slice(0, h.start) + `var(${cfg.bgVar}, ${cfg.fallback})` + out.slice(h.end);
      }
      fs.writeFileSync(file, out, 'utf8');
    }
  }
}

/** B：--soft-page → --bg-plain */
function migrateSoftPage() {
  const pages = fs.readdirSync(path.join(MP, 'pages'));
  for (const p of pages) {
    const file = path.join(MP, 'pages', p, 'index.wxss');
    if (!fs.existsSync(file)) continue;
    const src = fs.readFileSync(file, 'utf8');
    const n = (src.match(/var\(--soft-page(?:,\s*[^)]*)?\)/g) || []).length;
    if (!n) continue;
    plan(file, `var(--soft-page, …) × ${n}`, 'var(--bg-plain, #eef5fa)', '旧全站变量改名');
    if (APPLY) {
      fs.writeFileSync(file, src.replace(/var\(--soft-page(?:,\s*[^)]*)?\)/g, 'var(--bg-plain, #eef5fa)'), 'utf8');
    }
  }
}

/** C：品牌色 */
function migrateBrand() {
  const files = [path.join(MP, 'app.wxss')];
  for (const p of fs.readdirSync(path.join(MP, 'pages'))) {
    const f = path.join(MP, 'pages', p, 'index.wxss');
    if (fs.existsSync(f)) files.push(f);
  }
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    // app.wxss 里跳过生成段（那段是字面值，是刻意的）
    const skipFrom = file.endsWith('app.wxss') && src.indexOf(GEN_MARK) >= 0 ? src.indexOf(GEN_MARK) : src.length;
    const head = src.slice(0, skipFrom);
    const tail = src.slice(skipFrom);

    // app.wxss 里还要护住 page{} 的 --soft-page 定义（旧版留档）。
    // 它是一整条多值 background，若被替换成 rgba(var(--brand-rgb), …) 就成了
    // 「变量的值里再嵌 var()」—— app.wxss 原有注释明确说这在小程序 WebView 上支持参差，
    // 一律走字面值。这里用占位符护住，替换完再放回去。
    const LEGACY = /--soft-page:[\s\S]*?;\n/;
    const legacyMatch = file.endsWith('app.wxss') ? head.match(LEGACY) : null;
    const PH = '\u0000SOFTPAGE\u0000';
    const headIn = legacyMatch ? head.replace(LEGACY, PH) : head;

    let headOut = applyBrandMap(headIn);
    if (legacyMatch) headOut = headOut.replace(PH, legacyMatch[0]);

    if (headOut !== head) {
      const bl = head.split('\n');
      const al = headOut.split('\n');
      const diffLines = [];
      for (let i = 0; i < bl.length; i++) if (bl[i] !== al[i]) diffLines.push({ n: i + 1, b: bl[i].trim(), a: al[i].trim() });
      plan(file, `${diffLines.length} 行`, '写死品牌蓝 → 变量', '');
      changes[changes.length - 1].lines = diffLines;
      if (APPLY) fs.writeFileSync(file, headOut + tail, 'utf8');
    }
  }
}

/** D：首页 Hero */
function migrateHero() {
  const file = path.join(MP, 'pages', 'home', 'index.wxss');
  let src = fs.readFileSync(file, 'utf8');
  const orig = src;

  const steps = [
    {
      note: '删掉 .home 里的 --hero-glow-1/2/3（改由主题包提供）',
      test: /\n\s*\/\* Hero 浅色底[\s\S]*?--hero-glow-3:[^;]*;\n/,
      run: (s) => s.replace(/\n[ \t]*\/\* Hero 浅色底[\s\S]*?--hero-glow-3:[^;]*;\n/, '\n'),
    },
    {
      note: '.hero 底色 → var(--hero-card, …)',
      test: /background: linear-gradient\(135deg, #cffafe, #bae6fd 44%, #bfdbfe\);/,
      run: (s) => s.replace(
        'background: linear-gradient(135deg, #cffafe, #bae6fd 44%, #bfdbfe);',
        'background: var(--hero-card, linear-gradient(135deg, #cffafe, #bae6fd 44%, #bfdbfe));'),
    },
    {
      note: '.hero 投影 → var(--hero-shadow, …)（跟主题包，不跟强调色）',
      test: /box-shadow: 0 8rpx 24rpx rgba\(59, 130, 246, 0\.14\);/,
      run: (s) => s.replace(
        'box-shadow: 0 8rpx 24rpx rgba(59, 130, 246, 0.14);',
        'box-shadow: 0 8rpx 24rpx var(--hero-shadow, rgba(59, 130, 246, 0.14));'),
    },
    {
      note: '.hero-shine 第三格 → var(--hero-shine, …)',
      test: /rgba\(6, 182, 212, 0\.35\)/,
      run: (s) => s.replace(
        'rgba(6, 182, 212, 0.35)',
        'var(--hero-shine, rgba(6, 182, 212, 0.35))'),
    },
    {
      note: '.hero-glow 三团光加字面量兜底',
      test: /var\(--hero-glow-1\)/,
      run: (s) => s
        .replace('var(--hero-glow-1)', 'var(--hero-glow-1, rgba(255, 255, 255, 0.72))')
        .replace('var(--hero-glow-2)', 'var(--hero-glow-2, rgba(59, 130, 246, 0.16))')
        .replace('var(--hero-glow-3)', 'var(--hero-glow-3, rgba(6, 182, 212, 0.14))'),
    },
  ];

  for (const st of steps) {
    if (!st.test.test(src)) { report.push('  ✗ home: 未命中 —— ' + st.note); continue; }
    const next = st.run(src);
    if (next === src) { report.push('  ✗ home: 替换无变化 —— ' + st.note); continue; }
    report.push('  ✓ home: ' + st.note);
    src = next;
  }
  if (APPLY && src !== orig) fs.writeFileSync(file, src, 'utf8');
}

/** E：WXML 根容器挂 {{tk}} */
function migrateWxml() {
  const dir = path.join(MP, 'pages');
  for (const p of fs.readdirSync(dir)) {
    if (p === 'login') continue;   // 登录页不跟随主题
    const file = path.join(dir, p, 'index.wxml');
    if (!fs.existsSync(file)) continue;
    const src = fs.readFileSync(file, 'utf8');
    const m = /^<view class="([^"{]*?)"/.exec(src);
    if (!m) { report.push('  ? ' + p + ': 首行不是 <view class="…">，需人工处理'); continue; }
    if (m[1].includes('{{tk}}')) continue;
    const next = '<view class="' + m[1].trim() + ' {{tk}}"';
    plan(file, src.slice(0, 60), next, '根容器挂主题类');
    if (APPLY) fs.writeFileSync(file, next + src.slice(m[0].length), 'utf8');
  }
}

/** F：JS 挂 behaviors —— ⛔ 已废弃，别再启用
 *
 *  原实现给每个页面插 `behaviors: [themeBehavior]`。**这条路不生效**：
 *  `Page` 构造器「只能使用数据、简单生命周期和事件响应函数」，
 *  behaviors 走 Component 的规则，而 Behavior 顶层不认页面生命周期
 *  （onLoad/onShow 会写在 methods 里），写在顶层的被**静默忽略** ——
 *  表现是「只有手动 setData 过的那一页能变色」，非常难查。
 *
 *  现在改成显式调用：`theme.attach(this)` 写在每个页面自己的 onLoad / onShow 里。
 *  迁移脚本是 scripts/migrate-mp-theme-attach.cjs。
 *
 *  ⚠️ 保留这条空函数只为一个目的：**万一有人重新跑本脚本，不要再把 behaviors 写回去**。
 */
function migrateJs() {
  console.log('（跳过节 F：behaviors 方案已废弃，改用显式 theme.attach()，见 migrate-mp-theme-attach.cjs）');
}

// ---------------------------------------------------------------- 输出

console.log(APPLY ? '===== 落盘模式 =====' : '===== DRY-RUN（加 --apply 才落盘）=====');
// ⚠️ 顺序有依赖：migrateHero 必须在 migrateBrand 之前。
//    品牌色替换会把首页 .hero 那句 `rgba(59, 130, 246, 0.14)` 提前改成
//    `rgba(var(--brand-rgb), 0.14)`，Hero 步骤再按字面值去找就找不到了 ——
//    结果投影色跟着「强调色」走，而它本该跟着「主题包」（Hero 的底是主题包给的）。
//    这个顺序踩过一次，别调。
migrateBackgrounds();
migrateSoftPage();
migrateHero();
migrateBrand();
migrateWxml();
migrateJs();

console.log('');
for (const c of changes) {
  console.log(`• ${rel(c.file)}  —— ${c.note}`);
  if (c.lines) {
    for (const l of c.lines) console.log(`    L${l.n}: ${l.b}\n       → ${l.a}`);
  } else if (c.before && c.after && c.before.length < 90) {
    console.log(`    ${c.before.replace(/\n/g, ' ').slice(0, 88)}`);
    console.log(` →  ${c.after.replace(/\n/g, ' ').slice(0, 88)}`);
  }
}
if (report.length) { console.log('\n===== 需人工/异常 ====='); report.forEach((r) => console.log(r)); }
console.log('\n共 ' + changes.length + ' 处改动');

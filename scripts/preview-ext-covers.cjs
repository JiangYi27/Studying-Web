#!/usr/bin/env node
/**
 * 拓展知识「封面卡片墙」离线渲染台
 *
 * 目的：手绘的 SVG 封面（24 个母题）**必须看图才算验过** —— 渐变对不对、图形有没有
 * 跑出画布、meta 会不会换行挤两行，光看代码看不出来。这里不登录、不跑服务，
 * 直接把真实的 ext-covers.js + extension.css 渲染成卡片墙，配 shot.cjs 截图。
 *
 * ⚠️ ext-covers.js 是 ESM（`export const`），require 不进来；这里用「去掉 export 后
 *    eval」的方式取常量 —— **不另抄一份数据**，否则验的和跑的不是同一份。
 *
 * 用法：node scripts/preview-ext-covers.cjs [分类目录…]
 *   默认渲染 must-know + know-only。产出 .workbuddy/preview/ext-covers.html
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');

// ---- 取真实封面数据（剥掉 export 后 eval）----
const coverSrc = fs.readFileSync(path.join(ROOT, 'frontend/src/pages/extension/ext-covers.js'), 'utf8');
const body = coverSrc
  .replace(/^export\s+const\s+/m, 'const ')
  .replace(/^export\s+function\s+/m, 'function ')
  .replace(/^export\s+default\s+/m, '');
// eslint-disable-next-line no-eval
const EXT_COVERS = eval('(function(){' + body + '; return EXT_COVERS; })()');

const css = fs.readFileSync(path.join(ROOT, 'frontend/src/pages/extension/extension.css'), 'utf8');

const DIRS = process.argv.slice(2).length ? process.argv.slice(2) : ['must-know', 'know-only'];
const dirLabel = { 'must-know': '必背知识', 'know-only': '了解即可' };

// ---- 分类注册表：拿 label 与 guide（「新手怎么学」提示只在配了 guide 的分类上渲染）----
const categories = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/extension-categories.json'), 'utf8')).grammar;
const catByDir = {};
for (const c of categories) catByDir[c.dir] = c;
for (const c of categories) dirLabel[c.dir] = c.label;

// 与 ExtensionView.vue 里的导览块**逐字对应**（改那边记得同步这里，否则预览验的不是真实样子）
function guideHtml(guide) {
  if (!guide) return '';
  const stageHtml = (guide.stages || []).map((s) =>
    '<li><span class="ext-guide-name">' + s.name + '</span>'
    + '<span class="ext-guide-range">' + s.range + '</span></li>').join('');
  return '<div class="ext-guide">'
    + '<div class="ext-guide-head"><i class="fa-solid fa-compass"></i>'
    + '<div class="ext-guide-headtext"><strong>' + guide.title + '</strong>'
    + '<span>' + guide.sub + '</span></div>'
    + '<button class="ext-guide-start"><span>从第 1 篇开始</span>'
    + '<i class="fa-solid fa-arrow-right"></i></button></div>'
    + '<ul class="ext-guide-stages">' + stageHtml + '</ul></div>';
}

let html = '';
let total = 0;
let missing = 0;

function title(name) {
  return name.replace(/\.md$/i, '').replace(/^\d{1,2}[-_]\s*/, '');
}

// 与 ExtensionView.vue 的 docTypeLabel 逐字对应（改那边记得同步这里，否则预览验的不是真实样子）：
// 优先显示篇目序号，没编号才回落文件类型。
function badge(name) {
  const m = String(name).match(/^(\d{1,2})[-_]/);
  if (m) return m[1].padStart(2, '0');
  return /\.docx?$/i.test(name) ? 'DOCX' : 'MD';
}

for (const dir of DIRS) {
  const abs = path.join(ROOT, 'knowledge/extension', dir);
  if (!fs.existsSync(abs)) continue;
  const files = fs.readdirSync(abs).filter((f) => f.endsWith('.md'))
    .sort((a, b) => a.localeCompare(b, 'zh-Hans-CN', { numeric: true }));
  html += `<div class="pv-sec">${dirLabel[dir] || dir} · ${files.length} 篇</div>`
    + guideHtml(catByDir[dir] && catByDir[dir].guide)
    + '<div class="ext-cards">';
  for (const f of files) {
    total++;
    const c = EXT_COVERS[f];
    if (!c) { missing++; console.log('✗ 无封面：' + f); }
    const cover = c
      ? `<div class="ext-cover ${c.theme}"><span class="ext-cover-art">${c.svg}</span>`
        + (c.rec ? '<span class="ext-rec"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.3 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z"/></svg>推荐</span>' : '')
        + '</div>'
      : '';
    html += `<button class="ext-card${c ? ' has-cover' : ''}">`
      + cover
      + '<div class="ext-card-body"><div class="ext-card-top">'
      + `<span class="ext-card-title">${title(f)}</span><span class="ext-card-badge">${badge(f)}</span></div>`
      + `<span class="ext-card-desc">${c ? c.meta : ''}</span></div></button>`;
  }
  html += '</div>';
}

const out = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8" /><title>拓展知识封面墙</title>
<style>
  body { margin: 0; background: #f6f8fb; font-family: -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif; }
  .pv-sec { padding: 14px 26px 4px; font-size: 13px; font-weight: 700; color: #0f172a; letter-spacing: .5px; }
  .ext-home { padding: 0 0 30px; }
  ${css}
</style></head>
<body><div class="ext-home">${html}</div></body></html>`;

const outDir = path.join(ROOT, '.workbuddy/preview');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'ext-covers.html');
fs.writeFileSync(outFile, out, 'utf8');
console.log(outFile);
console.log(`共 ${total} 篇，缺封面 ${missing} 篇`);

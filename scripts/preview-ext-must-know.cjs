#!/usr/bin/env node
/**
 * 拓展知识「正文 + 收藏 + 自测」渲染台
 * ⚠️ 文件名是历史遗留（最初只服务 must-know）：现在**任意分类都能渲染**，
 *    第三个参数传分类目录即可（默认 must-know）。
 *
 * 目的：不登录、不跑服务，直接把真实 md 用**线上的同一套 CSS**（markdown.css +
 * extension.css）渲染出来，并复刻 ext-favorite.js 的注入逻辑（每行一个 ☆ 列、
 * 按中文列表头打 st-hide），用来肉眼/截图验证：
 *   · 表格是不是真的渲染成表格（不是被写成纯文本）
 *   · 每一行是否都拿到 ☆ 收藏格
 *   · 开自测模式后中文列是否真的被隐掉（visibility:hidden）
 *
 * ⚠️ 只有 FAVORITE_DOCS 里的文档才注入 ☆（从 ext-favorite.js 真实读取判断）——
 *    否则看 translation 会看到一整列 ☆，而真页面根本没有，属于**假象**。
 *
 * ⚠️ 这里的注入逻辑是从 ext-favorite.js **抄的**（那边是 ESM 且 import 了 @/api/http，
 *    require 不进来）。所以本脚本只能验「结构与样式」，**不能替代线上真实注入**的验证 ——
 *    真正确认收藏能不能存，得在登录后的真页面上点一次。
 *
 * 用法：node scripts/preview-ext-must-know.cjs <文件名.md> [自测(0|1)] [分类目录]
 * 产出：.workbuddy/preview/ext-<文件名>.html
 */
const fs = require('node:fs');
const path = require('node:path');
const { marked } = require('marked');

marked.setOptions({ breaks: true, gfm: true });

const ROOT = path.join(__dirname, '..');
const [docFile, selfTestArg, dirArg] = process.argv.slice(2);
if (!docFile) {
  console.error('用法：node scripts/preview-ext-must-know.cjs <文件名.md> [自测(0|1)] [分类目录]');
  console.error('  分类目录默认 must-know；可传 know-only / translation / speaking / question-types');
  process.exit(1);
}
const selfTest = selfTestArg === '1';
const CAT_DIR = dirArg || 'must-know';

// 该文档在真实页面上到底会不会被注入 ☆ 收藏列，取决于 FAVORITE_DOCS。
// 不判断的话，拿本台子看 translation 会看到一整列 ☆ —— **那是假象**，真页面没有。
// ⚠️ 与 ext-covers.js 同理：ext-favorite.js 也是 ESM，require 不进来，剥掉 export 后 eval。
const favSrc = fs.readFileSync(path.join(ROOT, 'frontend', 'src', 'ext-favorite.js'), 'utf8')
  .replace(/^import .*$/gm, '')
  .replace(/^export\s+/gm, '');
// eslint-disable-next-line no-eval
const { FAVORITE_DOCS, keyOfCells } = eval('(function(){' + favSrc + '; return { FAVORITE_DOCS: FAVORITE_DOCS, keyOfCells: keyOfCells }; })()');
const shouldInject = FAVORITE_DOCS.includes(docFile);

const mdPath = path.join(ROOT, 'knowledge', 'extension', CAT_DIR, docFile);
if (!fs.existsSync(mdPath)) { console.error('找不到文件：' + mdPath); process.exit(1); }
const md = fs.readFileSync(mdPath, 'utf8');
const body = marked.parse(md);

const markdownCss = fs.readFileSync(path.join(ROOT, 'frontend', 'src', 'markdown.css'), 'utf8');
const extCss = fs.readFileSync(path.join(ROOT, 'frontend', 'src', 'pages', 'extension', 'extension.css'), 'utf8');

// —— 注入脚本：复刻 ext-favorite.js collectItems + applyFavorites + markChineseForSelfTest ——
const injectScript = `
(function () {
  var article = document.querySelector('.ext-article .markdown-body');
  var CN_HEAD_RE = /中文|释义|翻译|词义|意思/;
  // 0) 复刻 md-enhance.js 第 2 步：表格外包一层 .md-table-wrap
  //    ⚠️ 少了这步，所有依赖它的 CSS 全部不生效 —— 最典型的是
  //      「☆ 列窄屏 34px 上限」和「:has(.ext-tier) 收内边距」都不apply，
  //      于是量出来的列宽是假的（☆ 列会占 57px 而不是 34px），照着它调样式必然调歪。
  article.querySelectorAll('table').forEach(function (table) {
    if (table.parentElement && table.parentElement.classList.contains('md-table-wrap')) return;
    var w = document.createElement('div');
    w.className = 'md-table-wrap';
    table.parentNode.insertBefore(w, table);
    w.appendChild(table);
  });
  // 该文档是否属于 FAVORITE_DOCS —— 不属于就**不注入**（与真实页面一致）
  if (${shouldInject ? 'false' : 'true'}) {
    var bar0 = document.createElement('div');
    bar0.className = 'pv-stat';
    bar0.textContent = '${CAT_DIR} / ${docFile} · 本分类不在 FAVORITE_DOCS 里，真实页面也不注入 ☆ 收藏列';
    document.body.insertBefore(bar0, document.body.firstChild);
    return;
  }
  // 1) 每行一个收藏格（≥2 列的 td 行才算一条）
  //    key 算法**从 ext-favorite.js 抽出来用同一份**（keyOfCells 由 Node 侧 eval 后注入）——
  //    以前这里写的是 tr.rowIndex，与真实页面（旧版是行序号、新版是内容指纹）都不一致，
  //    属于"两份实现"，调 key 相关的行为会被带歪。
  ${keyOfCells.toString()}
  var _seenKey = {};
  article.querySelectorAll('table').forEach(function (table) {
    var headerHandled = false;
    table.querySelectorAll('tr').forEach(function (tr) {
      if (tr.querySelector('th')) {
        if (!headerHandled) {
          var th = document.createElement('th');
          th.className = 'ext-fav-th';
          tr.insertBefore(th, tr.firstChild);
          headerHandled = true;
        }
        return;
      }
      if (tr.querySelectorAll(':scope > td').length < 2) return;
      var cell = document.createElement('td');
      cell.className = 'ext-fav-cell';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ext-fav-btn';
      btn.textContent = '☆';
      cell.appendChild(btn);
      tr.insertBefore(cell, tr.firstChild);
      // 行内容指纹（跳过自己插的收藏格）
      var txts = [];
      tr.querySelectorAll(':scope > td').forEach(function (td) {
        if (td.classList.contains('ext-fav-cell')) return;
        txts.push((td.textContent || '').replace(/\\s+/g, ' ').trim());
      });
      var base = keyOfCells(txts);
      _seenKey[base] = (_seenKey[base] || 0) + 1;
      tr.dataset.extKey = _seenKey[base] > 1 ? base + '-' + _seenKey[base] : base;
    });
  });
  // 2) 中文列打标（自测模式据此隐藏）
  function contentCells(row) {
    var out = [];
    for (var i = 0; i < row.children.length; i++) {
      var c = row.children[i];
      if (c.classList.contains('ext-fav-th') || c.classList.contains('ext-fav-cell')) continue;
      out.push(c);
    }
    return out;
  }
  article.querySelectorAll('table').forEach(function (table) {
    var headerRow = table.querySelector('tr');
    if (!headerRow) return;
    var ths = contentCells(headerRow).filter(function (c) { return c.tagName === 'TH'; });
    var hideIdx = [];
    ths.forEach(function (th, i) { if (CN_HEAD_RE.test(th.textContent || '')) hideIdx.push(i); });
    if (!hideIdx.length) return;
    ths.forEach(function (th, i) { if (hideIdx.indexOf(i) >= 0) th.classList.add('st-hide'); });
    table.querySelectorAll('tr').forEach(function (tr) {
      if (tr.querySelector('th')) return;
      var tds = contentCells(tr).filter(function (c) { return c.tagName === 'TD'; });
      hideIdx.forEach(function (i) { if (tds[i]) tds[i].classList.add('st-hide'); });
    });
  });
  // 3) 自测模式
  if (${selfTest ? 'true' : 'false'}) article.classList.add('self-test-active');
  // 4) 统计
  var rows = article.querySelectorAll('[data-ext-key]').length;
  var bar = document.createElement('div');
  bar.className = 'pv-stat';
  bar.textContent = '可收藏行（☆）' + rows + ' 个 · 自测模式：' + (${selfTest ? "'开'" : "'关'"});
  document.body.insertBefore(bar, document.body.firstChild);
})();
`;

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>${docFile}</title>
<style>
  body { margin: 0; background: #f6f8fb; font-family: -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif; }
  .pv-stat { padding: 8px 16px; background: #0f172a; color: #fff; font-size: 13px; letter-spacing: .5px; }
  .ext-content.reading { padding: 18px 22px 40px; max-width: 1180px; margin: 0 auto; }
  ${markdownCss}
  ${extCss}
</style>
</head>
<body>
<div class="ext-content reading">
  <div class="ext-article">
    <article class="markdown-body">${body}</article>
  </div>
</div>
<script>${injectScript}</script>
</body>
</html>`;

const outDir = path.join(ROOT, '.workbuddy', 'preview');
fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'ext-' + docFile.replace(/\.md$/i, '') + (selfTest ? '-selftest' : '') + '.html');
fs.writeFileSync(outFile, html, 'utf8');
console.log(outFile);

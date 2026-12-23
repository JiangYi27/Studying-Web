#!/usr/bin/env node
/**
 * 预览：小程序「拓展资料阅读页」的 VIP 试读遮罩（pages/doc）
 * ------------------------------------------------------------------
 * 读**真实的** app.wxss + pages/doc/index.wxss，手写一小段与该区块等价的 HTML。
 * 只关心一件事：普通档读到试读末尾时，遮罩的渐隐 + 升级卡长什么样。
 *
 * 用法：node scripts/preview-mp-doc-lock.cjs
 *       node scripts/shot.cjs .workbuddy/preview/mp-doc-lock.html out.png 415 900 1400
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const MP = path.join(ROOT, 'miniprogram');
const OUT_DIR = path.join(ROOT, '.workbuddy', 'preview');
const WIDTH = 375;

const appCss = fs.readFileSync(path.join(MP, 'app.wxss'), 'utf8');
const pageCss = fs.readFileSync(path.join(MP, 'pages', 'doc', 'index.wxss'), 'utf8');

/** rpx → px（750rpx = 框宽）；顺带处理内联 style 里的 rpx */
function rpx2px(css) {
  return css.replace(/(-?\d*\.?\d+)rpx/g, (_, n) => (Number(n) * WIDTH / 750).toFixed(3) + 'px');
}

/** 剥注释（注释里的花括号会切碎规则） */
function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

/** page{} 选择器改写成 .mp-frame（预览里没有 page 元素） */
function mapPage(css) {
  return css.replace(/(^|[\s,}])page(\s*\{)/g, '$1.mp-frame$2');
}

function prepare(css) {
  return rpx2px(mapPage(stripComments(css)));
}

const styles = prepare(appCss) + '\n' + prepare(pageCss);

const LOCK_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#8a6d3b" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>';

// 一个「VIP 试读结束」的正文尾部 + 遮罩（字段名与 index.wxml 一致）
const body = `
<div class="mp-frame">
  <div class="content doc-content" style="font-size:30rpx">
    <div class="chunk">
      <p>英语的语序和中文最大的不同，是它习惯把修饰成分往后放。中文说"昨天在图书馆看的那本书"，
      英语则要先立主干 the book，再把"昨天在图书馆看的"用定语从句挂在后面。</p>
      <p>所以做翻译时，第一步永远是找主干：主语是谁、谓语是什么、宾语是什么。找到主干，
      剩下的成分再按中文习惯重新排列。这一步不牢，后面怎么润色都是错的。</p>
      <p>举个最常见的例子："我昨天买的那只猫很调皮。"主干是"那只猫很调皮"，
      "我昨天买的"是修饰。写成英语就是 The cat I bought yesterday is very naughty.</p>
    </div>

    <!-- ⛔ 遮罩在正文卡内（与真实 wxml 一致） -->
    <div class="doc-lock">
      <div class="doc-lock-fade"></div>
      <div class="doc-lock-card">
        <img class="doc-lock-ic" src="data:image/svg+xml;base64,${Buffer.from(LOCK_SVG).toString('base64')}">
        <div class="doc-lock-title">试读结束</div>
        <div class="doc-lock-desc">普通档每篇可试读前 20%，开通会员后可阅读全文</div>
      </div>
    </div>
  </div>
</div>
`;

const html = `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=${WIDTH},initial-scale=1">
<style>
  * { margin: 0; padding: 0; }
  *, *::before, *::after { animation-duration: 0s !important; transition-duration: 0s !important; }
  body { background: #eef2f7; padding: 24px; display: flex; justify-content: center; }
  /* 手机框必须带 transform，否则 fixed 元素会脱离包含块 */
  .mp-frame {
    width: ${WIDTH}px;
    background: linear-gradient(180deg, #eef5fa 0%, #f7fbfe 40%, #eef5fa 100%);
    padding: 28rpx 28rpx 60rpx;
    transform: translateZ(0);
    overflow: hidden;
  }
${styles}
</style></head>
<body>${body}</body></html>`;

fs.mkdirSync(OUT_DIR, { recursive: true });
const out = path.join(OUT_DIR, 'mp-doc-lock.html');
fs.writeFileSync(out, html, 'utf8');
console.log('written:', out);

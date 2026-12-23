#!/usr/bin/env node
/**
 * 预览：小程序「拓展知识列表页」的 VIP 试读提示条（pages/extension）
 * ------------------------------------------------------------------
 * 读真实 app.wxss + pages/extension/index.wxss，只渲染「搜索框 + 试读提示条 + 一张分类卡」，
 * 用来确认提示条与搜索框的间距、琥珀底色是否协调、长文案是否折行到难看。
 *
 * 用法：node scripts/preview-mp-ext-trial.cjs
 *       node scripts/shot.cjs .workbuddy/preview/mp-ext-trial.html out.png 415 900 1200
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const MP = path.join(ROOT, 'miniprogram');
const OUT_DIR = path.join(ROOT, '.workbuddy', 'preview');
const WIDTH = 375;

const appCss = fs.readFileSync(path.join(MP, 'app.wxss'), 'utf8');
const pageCss = fs.readFileSync(path.join(MP, 'pages', 'extension', 'index.wxss'), 'utf8');

function rpx2px(css) {
  return css.replace(/(-?\d*\.?\d+)rpx/g, (_, n) => (Number(n) * WIDTH / 750).toFixed(3) + 'px');
}
function stripComments(css) { return css.replace(/\/\*[\s\S]*?\*\//g, ''); }
function mapPage(css) { return css.replace(/(^|[\s,}])page(\s*\{)/g, '$1.mp-frame$2'); }
function prepare(css) { return rpx2px(mapPage(stripComments(css))); }

const styles = prepare(appCss) + '\n' + prepare(pageCss);

const LOCK_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#8a6d3b" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>';
const lockIcon = 'data:image/svg+xml;base64,' + Buffer.from(LOCK_SVG).toString('base64');
const SEARCH_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
const searchIcon = 'data:image/svg+xml;base64,' + Buffer.from(SEARCH_SVG).toString('base64');

const body = `
<div class="mp-frame">
  <div class="ext" style="padding-top:44px">
    <div class="ext-head">
      <div class="ext-nav" style="min-height:32px">
        <div class="ext-nav-title">拓展知识</div>
      </div>
    </div>

    <div class="ext-search">
      <img class="ext-search-ic" src="${searchIcon}">
      <input class="ext-search-input" placeholder="搜索资料标题或简介" placeholder-class="ext-search-ph">
    </div>

    <!-- VIP 试读提示条（普通档才有） -->
    <div class="ext-trial">
      <img class="ext-trial-ic" src="${lockIcon}">
      <span class="ext-trial-txt">普通档每篇可试读前 20%，开通会员可看全文</span>
    </div>

    <div class="ext-cat card">
      <div class="ext-cat-head">
        <span class="ext-cat-name">翻译技巧</span>
        <span class="ext-cat-count">18 篇</span>
        <div class="chev chev-open"></div>
      </div>
      <div class="ext-cat-body ext-cat-body-open">
        <div class="ext-doc">
          <div class="ext-doc-body">
            <div class="ext-doc-title">主干优先，修饰后挂</div>
            <div class="ext-doc-sub">先找主谓宾，再把修饰成分按中文习惯重排</div>
          </div>
        </div>
        <div class="ext-doc">
          <div class="ext-doc-body">
            <div class="ext-doc-title">定语从句的三种拆法</div>
            <div class="ext-doc-sub">短句前置、长句后置、独立成句</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</div>
`;

const html = `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=${WIDTH},initial-scale=1">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  *, *::before, *::after { animation-duration: 0s !important; transition-duration: 0s !important; }
  body { background: #eef2f7; padding: 24px; display: flex; justify-content: center; }
  .mp-frame {
    width: ${WIDTH}px;
    background: linear-gradient(180deg, #eef5fa 0%, #f7fbfe 40%, #eef5fa 100%);
    transform: translateZ(0);
    overflow: hidden;
  }
  .ext-nav-title { font-size: 34rpx; font-weight: 700; color: var(--ink, #0f172a); }
  input { border: none; outline: none; background: transparent; }
${styles}
</style></head>
<body>${body}</body></html>`;

fs.mkdirSync(OUT_DIR, { recursive: true });
const out = path.join(OUT_DIR, 'mp-ext-trial.html');
fs.writeFileSync(out, html, 'utf8');
console.log('written:', out);

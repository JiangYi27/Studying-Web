#!/usr/bin/env node
/**
 * public/ 静态 HTML 校验器（2026-12-23 新增）
 *
 * 为什么需要：public/ 下约 4 万行课件页（最大 choice.html 5000+ 行）**完全不进任何机器校验**。
 * vite 把 public/ 原样复制（现已是 copyPublicDir:false，连复制都不做），不解析、不打包；
 * check-vue-expose 只扫 frontend/src 的 .vue。所以改错一个标签、删掉一个被引用的文件，
 * 没有任何东西会报警 —— 只有线上打开那个页面才炸。这是目前最大的质量盲区。
 *
 * 校验项（ERROR 会让退出码变 1）：
 *   1. 标签闭合平衡 —— 容器标签未闭合 / 多余的闭合标签
 *   2. 本地资源存在性 —— src / href 指向的相对路径在磁盘上必须存在
 *   3. id 唯一性 —— 同一文档内 id 不得重复
 *   4. script / style 块必须闭合
 *
 * 刻意不做的事：
 *   · 不校验 HTML5 允许省略的闭合标签（li / p / td / tr / option / dt / dd），
 *     那不算错误，误报会把工具变成噪音而没人用。
 *   · 不做 W3C 全量校验（需要外部服务，离线跑不了）。
 *   · 不校验外链（http/https/CDN）—— 那是可用性问题，不是结构错误。
 *
 * 用法：
 *   node tools/check-static-html.cjs            # 扫 public/ 全部 html
 *   node tools/check-static-html.cjs --quiet    # 只输出有问题的文件
 *   node tools/check-static-html.cjs <文件...>   # 只查指定文件
 */
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const argv = process.argv.slice(2);
const QUIET = argv.includes('--quiet');
const explicit = argv.filter((a) => !a.startsWith('--'));

// ── HTML 规则 ──────────────────────────────────────────────
// void 元素：没有闭合标签
const VOID = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);
// HTML5 允许省略闭合标签的元素：遇到同级开标签就隐式闭合，不报错
const OPTIONAL_CLOSE = new Set(['li', 'p', 'td', 'th', 'tr', 'option', 'dt', 'dd', 'thead', 'tbody', 'tfoot']);
// 开启这些标签会隐式闭合前面的同类
const IMPLICIT_CLOSE = {
  li: ['li'],
  td: ['td', 'th'],
  th: ['td', 'th'],
  tr: ['tr', 'td', 'th'],
  option: ['option'],
  dt: ['dt', 'dd'],
  dd: ['dt', 'dd'],
  p: ['p'],
};
// 块级开标签会隐式闭合 <p>
const CLOSES_P = new Set([
  'address', 'article', 'aside', 'blockquote', 'div', 'dl', 'fieldset', 'footer',
  'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'main', 'nav',
  'ol', 'p', 'pre', 'section', 'table', 'ul',
]);
// 这些必须严格闭合，缺失即 ERROR（可选闭合的不在此列）
const STRICT = new Set([
  'html', 'head', 'body', 'div', 'section', 'main', 'nav', 'aside', 'header', 'footer',
  'article', 'ul', 'ol', 'table', 'form', 'select', 'textarea', 'button',
  'script', 'style', 'title', 'span', 'a', 'label', 'canvas', 'svg', 'iframe', 'video', 'audio',
]);
// 需要校验存在性的属性
const ASSET_ATTRS = ['src', 'href', 'poster', 'data-src'];

/** 递归收集 html 文件 */
function collect(dir, out = []) {
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) collect(p, out);
    else if (e.isFile() && /\.html?$/i.test(e.name)) out.push(p);
  }
  return out;
}

/** 把一段文本换成等长的空白（保留换行），这样偏移量与行号仍对应原文 */
function mask(s) {
  return s.replace(/[^\n]/g, ' ');
}

/**
 * 把注释与 script/style 正文换成等长空白。
 * ⚠️ 必须是**等长**替换：早期版本直接删掉正文，导致后面所有 <tag> 的
 * index 偏移错位，报出来的行号是错的（tasks.html 曾被误报成第 32 行，
 * 实际在第 700 行）。等长掩码能让 lineOf() 的结果与原文一致。
 */
function maskNoise(html) {
  let text = html.replace(/<!--[\s\S]*?-->/g, mask);
  text = text.replace(/<(script|style)\b([^>]*)>([\s\S]*?)<\/\1>/gi, (m, tag, attrs, body) => `<${tag}${attrs}>${mask(body)}</${tag}>`);
  return text;
}

/** 判断是否需要校验存在性的本地路径 */
function isLocalAsset(v) {
  if (!v) return false;
  const s = v.trim();
  if (!s) return false;
  if (s.startsWith('#')) return false;                       // 页内锚点
  if (/^(https?:)?\/\//i.test(s)) return false;              // 外链 / 协议相对
  if (/^(data|blob|mailto|tel|javascript|about):/i.test(s)) return false;
  if (s.startsWith('{') || s.startsWith('$')) return false;  // 模板占位
  return true;
}

function checkFile(file) {
  const errors = [];
  const warns = [];
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const seenIds = new Map();
  let html;
  try { html = fs.readFileSync(file, 'utf8'); } catch (e) {
    return { rel, errors: ['读取失败：' + e.message], warns, stats: null };
  }

  const dir = path.dirname(file);
  const text = maskNoise(html);

  // ── 1 & 4. 标签闭合 ──
  const stack = [];
  const tagRe = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;
  let m;
  while ((m = tagRe.exec(text))) {
    const closing = m[1] === '/';
    const tag = m[2].toLowerCase();
    const attrs = m[3] || '';
    const selfClose = m[4] === '/';

    if (!closing) {
      // 隐式闭合
      const closers = IMPLICIT_CLOSE[tag];
      if (closers) {
        while (stack.length && closers.includes(stack[stack.length - 1])) stack.pop();
      }
      if (CLOSES_P.has(tag) && stack.length && stack[stack.length - 1] === 'p') stack.pop();

      // ⚠️ 资源与 id 检查必须在 void/selfClose 的 continue **之前**：
      // img / link / source / input / embed 全是 void 元素，而它们恰恰是最常带
      // src/href 的一批。早期版本把 continue 放在前面，导致 <img src="不存在.png">
      // 完全不报错（自检用例 ok-void.html 抓到的）。
      for (const attr of ASSET_ATTRS) {
        const am = new RegExp('\\b' + attr + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i').exec(attrs);
        if (!am) continue;
        const val = am[1] ?? am[2] ?? am[3];
        if (!isLocalAsset(val)) continue;
        const clean = val.split('#')[0].split('?')[0];
        if (!clean) continue;
        // 只校验相对路径；绝对路径（/xxx）由 server.js 的静态挂载决定，磁盘位置不同
        if (clean.startsWith('/')) continue;
        let target;
        try { target = path.join(dir, decodeURIComponent(clean)); } catch { continue; }
        if (!fs.existsSync(target)) {
          errors.push(`本地资源不存在：<${tag} ${attr}="${val}"> → ${path.relative(ROOT, target).replace(/\\/g, '/')}`);
        }
      }

      // id 唯一性
      const idm = /\bid\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i.exec(attrs);
      if (idm) {
        const id = idm[1] ?? idm[2] ?? idm[3];
        if (id) {
          if (seenIds.has(id)) errors.push(`id 重复："${id}"（首次出现于第 ${seenIds.get(id)} 行）`);
          else seenIds.set(id, lineOf(text, m.index));
        }
      }

      if (VOID.has(tag) || selfClose) continue;
      stack.push(tag);
    } else {
      if (VOID.has(tag)) { errors.push(`void 元素不应有闭合标签：</${tag}>`); continue; }
      let idx = -1;
      for (let i = stack.length - 1; i >= 0; i--) if (stack[i] === tag) { idx = i; break; }
      if (idx < 0) {
        errors.push(`多余的闭合标签：</${tag}>（第 ${lineOf(text, m.index)} 行）`);
      } else {
        // 弹出其上的未闭合标签
        const unclosed = stack.slice(idx + 1);
        for (const u of unclosed) {
          if (STRICT.has(u)) errors.push(`标签未闭合：<${u}>（在 </${tag}> 之前，第 ${lineOf(text, m.index)} 行）`);
        }
        stack.length = idx;
      }
    }
  }
  for (const u of stack) {
    if (STRICT.has(u)) errors.push(`标签未闭合：<${u}>（文件末尾）`);
  }

  return { rel, errors, warns, stats: { lines: html.split('\n').length - 1, bytes: Buffer.byteLength(html) } };
}

function lineOf(text, index) {
  let n = 1;
  for (let i = 0; i < index && i < text.length; i++) if (text[i] === '\n') n++;
  return n;
}

// ── 主流程 ────────────────────────────────────────────────
const files = explicit.length
  ? explicit.map((f) => path.resolve(ROOT, f))
  : collect(path.join(ROOT, 'public'));

if (!files.length) {
  console.log('没有找到 html 文件');
  process.exit(0);
}

let bad = 0;
let totalErr = 0;
let totalLines = 0;
for (const f of files) {
  const r = checkFile(f);
  if (r.stats) totalLines += r.stats.lines;
  if (r.errors.length) {
    bad++;
    totalErr += r.errors.length;
    console.log(`\n❌ ${r.rel}`);
    r.errors.forEach((e) => console.log('   ' + e));
  } else if (!QUIET) {
    console.log(`✓ ${r.rel}  (${r.stats ? r.stats.lines : '?'} 行)`);
  }
}

console.log('\n────────────');
console.log(`扫描 ${files.length} 个 html / ${totalLines} 行，${bad} 个文件有问题，共 ${totalErr} 处错误`);
process.exit(bad ? 1 : 0);

/**
 * 共享 Markdown 增强脚本（课程学习 / 拓展阅读 / 资料库 三页共用）
 *
 * 在 v-html 渲染出正文后调用 enhanceMarkdown()：
 * - 代码块语法高亮（highlight.js，仅打包所需语言）
 * - 代码块语言标签 + 复制按钮
 * - 字符画图示（流程图等）：按图求解中文宽度比例并修正对齐，专属纸面样式
 * - Mermaid 图：```mermaid 代码块渲染为 SVG（按需加载，页面无图则零开销）
 * - 表格外包一层滚动容器，防止宽表撑破布局
 * - 正文图片点击放大（Esc / 点击遮罩关闭）
 */
import hljs from 'highlight.js/lib/core';
import { marked } from 'marked';
import c from 'highlight.js/lib/languages/c';
import cpp from 'highlight.js/lib/languages/cpp';
import bash from 'highlight.js/lib/languages/bash';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import python from 'highlight.js/lib/languages/python';

hljs.registerLanguage('c', c);
hljs.registerLanguage('cpp', cpp);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('json', json);
hljs.registerLanguage('python', python);

// 中日韩字符 + 全角标点（连续串）：等宽字体里其实际宽度不固定，需按图修正
const CJK_RUN = /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]+/g;
const CJK_TEST = /[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]/;
// 制表符 / 箭头 / 几何图形：出现 ≥2 个即视为字符画图示
const BOX_CHARS = /[\u2500-\u25FF]/g;

function copyText(text) {
  // clipboard API 优先；失败（非安全上下文等）退回 execCommand
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text);
  }
  return new Promise((resolve, reject) => {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;top:-9999px;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy') ? resolve() : reject(new Error('copy failed'));
    } catch (e) {
      reject(e);
    } finally {
      ta.remove();
    }
  });
}

/* ============ 字符画图示：对齐修正 ============ */

function median(arr) {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * 求解"1 个中文 ≈ 几个英文单元"的宽度比例 r。
 *
 * 这些字符画的来源不统一：实测全库有 r=1.5（AI 按半格习惯绘制）、
 * r≈1.82（Consolas+系统中文字体的编辑器）、r=2（严格两倍宽）三种。
 * 按图求解：找"┌─┐ 顶边 + 紧随的 │…│ 内容行"配对，
 * 由 顶边单元数 = 非中文单元数 + r × 中文字数 反解 r，取中位数。
 */
function solveCjkRatio(text) {
  const lines = text.split('\n');
  const est = [];
  for (let i = 0; i < lines.length; i++) {
    const top = /^\s*┌(.*)┐\s*$/.exec(lines[i]);
    if (!top || CJK_TEST.test(top[1])) continue;
    const topCells = [...top[1]].length;
    for (let j = i + 1; j <= Math.min(i + 3, lines.length - 1); j++) {
      const mid = /^\s*│(.*)│\s*$/.exec(lines[j]);
      if (!mid) continue;
      const inner = mid[1];
      const cjk = (inner.match(CJK_RUN) || []).join('').length;
      if (!cjk) break;
      const other = [...inner].length - cjk;
      const r = (topCells - other) / cjk;
      if (r >= 0.9 && r <= 2.4) est.push(r);
      break;
    }
  }
  return median(est);
}

/**
 * 把图示里的中文串包进按比例缩放的 span，使框线回到绘制时的网格上。
 * 比例基于当前字体实测的英文单元宽度换算，与具体字体无关。
 */
function alignDiagram(code) {
  if (!code) return;
  const ratio = solveCjkRatio(code.textContent);
  if (!ratio) return;

  // 实测当前字体下英文单元的像素宽（'i' 在等宽字体里占满一个单元）
  const probe = document.createElement('span');
  probe.textContent = 'iiii';
  probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre';
  code.appendChild(probe);
  const cell = probe.getBoundingClientRect().width / 4;
  probe.remove();
  if (!cell || !isFinite(cell)) return;
  const size = Math.round(cell * ratio * 100) / 100;

  const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const n of nodes) {
    const t = n.textContent;
    CJK_RUN.lastIndex = 0;
    if (!CJK_RUN.test(t)) continue;
    CJK_RUN.lastIndex = 0;
    const frag = document.createDocumentFragment();
    let last = 0;
    let m;
    while ((m = CJK_RUN.exec(t)) !== null) {
      if (m.index > last) frag.appendChild(document.createTextNode(t.slice(last, m.index)));
      const sp = document.createElement('span');
      sp.className = 'md-cjk';
      sp.style.fontSize = size + 'px';
      sp.textContent = m[0];
      frag.appendChild(sp);
      last = m.index + m[0].length;
    }
    if (last < t.length) frag.appendChild(document.createTextNode(t.slice(last)));
    n.parentNode.replaceChild(frag, n);
  }
}

/* ============ Mermaid 图：按需渲染为 SVG ============ */

let mermaidPromise = null;

function renderMermaidBlock(pre, code) {
  const source = (code && code.textContent) || '';
  if (!source.trim()) return;
  mermaidPromise = mermaidPromise || import('mermaid').then((mod) => {
    const mermaid = mod.default;
    mermaid.initialize({
      startOnLoad: false,
      theme: 'neutral',
      securityLevel: 'strict',
      fontFamily: "'Segoe UI', 'Microsoft YaHei', sans-serif",
    });
    return mermaid;
  });
  const id = 'md-mmd-' + Math.random().toString(36).slice(2, 9);
  mermaidPromise
    .then((mermaid) => mermaid.render(id, source))
    .then(({ svg }) => {
      const box = document.createElement('div');
      box.className = 'md-mermaid';
      box.innerHTML = svg;
      pre.replaceWith(box);
    })
    .catch(() => { /* 语法错误等：保留源码展示，不强转 */ });
}

// 图片放大查看器（页面级只挂一次点击代理）
let viewerBound = false;
let activeMask = null;
let onViewerKey = null;

/** 关掉放大层，并一并摘掉 keydown —— 只 remove 节点会留下监听器，反复看图后越积越多 */
function closeImgViewer() {
  if (activeMask) { activeMask.remove(); activeMask = null; }
  if (onViewerKey) { document.removeEventListener('keydown', onViewerKey); onViewerKey = null; }
}

function ensureImgViewer() {
  if (viewerBound) return;
  viewerBound = true;
  document.addEventListener('click', (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement)) return;
    if (!img.closest('.markdown-body')) return;
    // 上一张没关干净就先关，避免叠两层遮罩
    closeImgViewer();
    const mask = document.createElement('div');
    mask.className = 'md-img-modal';
    const big = document.createElement('img');
    big.src = img.currentSrc || img.src;
    big.alt = img.alt || '';
    mask.appendChild(big);
    activeMask = mask;
    mask.addEventListener('click', closeImgViewer);
    onViewerKey = (ev) => { if (ev.key === 'Escape') closeImgViewer(); };
    document.addEventListener('keydown', onViewerKey);
    document.body.appendChild(mask);
  });
  // ⚠️ 放大层是全屏 z-index:9999。若用户开着它直接点侧栏/切路由，
  //    Vue 不会卸载这个手工挂到 body 的节点 → 遮罩残留，之后整页点击都被它吃掉。
  //    捕获阶段先关掉它，再让按钮自己的 handler 正常执行。
  const closeOnOutside = (e) => {
    if (activeMask && !activeMask.contains(e.target)) closeImgViewer();
  };
  document.addEventListener('pointerdown', closeOnOutside, true);
  document.addEventListener('click', closeOnOutside, true);
  window.addEventListener('pagehide', closeImgViewer);
}

/**
 * 增强指定范围内的 .markdown-body 内容（重复调用安全，已处理的块会跳过）
 * @param {ParentNode} [root] 查找范围，默认整个文档
 */
// ===== 4. 交互练习（.md-quiz，由后端 :::quiz 块渲染而来）=====
// 能力：点选项自动判对错、答完展开解析、锁定本题、计分、重做 / 只重做错题。
// 解析文字存在 data-why 里是 **markdown 原文**（后端不渲染它），要在这里过一遍 marked，
// 否则用户会看到字面 ** 和反引号。
function enhanceQuizzes(root) {
  const wrap = document.createElement('div');
  wrap.className = 'mq-batch';
  let host = null;

  root.querySelectorAll('.markdown-body .md-quiz').forEach((quiz) => {
    if (quiz.dataset.mqReady) return;
    quiz.dataset.mqReady = '1';

    // 收集题目到批容器（用于计分条），保持原顺序
    if (!host) {
      host = document.createElement('div');
      host.className = 'mq-host';
      quiz.parentNode.insertBefore(host, quiz);
    }
    host.appendChild(quiz);

    const ans = (quiz.dataset.ans || '').trim().toUpperCase();
    const whyMd = quiz.dataset.why || '';
    const stem = quiz.querySelector('.mq-stem');
    // 题面是单行，用 parseInline（走 parse 会被 <p> 包住、破坏布局）
    if (stem) {
      stem.innerHTML = renderStemMd(stem.textContent);
    }
    const opts = Array.from(quiz.querySelectorAll('.mq-o'));
    const whyBox = quiz.querySelector('.mq-why');
    if (whyBox) whyBox.innerHTML = '';

    if (!ans) return; // 没写答案就不做交互（宁可不判，也别乱判）

    opts.forEach((opt) => {
      opt.setAttribute('role', 'button');
      opt.setAttribute('tabindex', '0');
      const fire = () => choose(opt);
      opt.addEventListener('click', fire);
      opt.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fire(); }
      });
    });

    function choose(picked) {
      if (quiz.dataset.mqDone) return;
      quiz.dataset.mqDone = '1';
      const ok = picked.dataset.k === ans;
      opts.forEach((o) => {
        o.classList.add('mq-locked');
        if (o === picked && !ok) o.classList.add('mq-wrong');
        if (o !== picked && o.dataset.k === ans) o.classList.add('mq-right');
      });
      quiz.classList.add(ok ? 'mq-ok' : 'mq-no');
      if (whyBox) {
        const head = ok
          ? '<p class="mq-verdict mq-v-ok">✓ 答对了（' + ans + '）</p>'
          : '<p class="mq-verdict mq-v-no">✗ 答错了，正确答案是 ' + ans + '</p>';
        whyBox.innerHTML = head + '<div class="mq-why-body">' + renderInlineMd(whyMd) + '</div>';
      }
      updateScore();
    }
  });

  if (!host) return;
  // 已经有计分条就不重复插（enhanceMarkdown 可能被重复调用）
  if (host.nextElementSibling && host.nextElementSibling.classList.contains('mq-score')) return;

  const bar = document.createElement('div');
  bar.className = 'mq-score';
  bar.innerHTML = '<span class="mq-score-t">尚未作答</span>'
    + '<button type="button" class="mq-btn" data-act="all">重做一遍</button>'
    + '<button type="button" class="mq-btn" data-act="wrong">只重做错题</button>';
  host.parentNode.insertBefore(bar, host.nextSibling);

  function all() { return Array.from(host.querySelectorAll('.md-quiz')); }
  function updateScore() {
    const list = all().filter((q) => q.dataset.mqDone);
    const right = list.filter((q) => q.classList.contains('mq-ok')).length;
    const t = bar.querySelector('.mq-score-t');
    if (!t) return;
    t.textContent = list.length === 0
      ? '尚未作答'
      : '已答 ' + list.length + ' / ' + all().length + '　答对 ' + right + '　'
        + (list.length === all().length && right === all().length ? '全对 ✓' : (list.length - right ? '错 ' + (list.length - right) + ' 题' : ''));
  }
  function reset(onlyWrong) {
    all().forEach((q) => {
      const wasWrong = q.classList.contains('mq-no');
      if (onlyWrong && !wasWrong) return;
      delete q.dataset.mqDone;
      q.classList.remove('mq-ok', 'mq-no');
      q.querySelectorAll('.mq-o').forEach((o) => o.classList.remove('mq-locked', 'mq-right', 'mq-wrong'));
      const w = q.querySelector('.mq-why');
      if (w) w.innerHTML = '';
    });
    updateScore();
  }
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('.mq-btn');
    if (!b) return;
    reset(b.dataset.act === 'wrong');
  });
  updateScore();
}

// 题面：单行 markdown，只走行内（parse 会产出 <p> 把布局撑开）
function renderStemMd(md) {
  if (!md) return '';
  try {
    return marked.parseInline(md);
  } catch (_) {
    return md;
  }
}

// 解析：可能含列表（`- 选 A / C 都错在…`），必须走 parse 才能出 <ul><li>
function renderInlineMd(md) {
  if (!md) return '';
  try {
    return marked.parse(md, { breaks: true });
  } catch (_) {
    return md;
  }
}

// ===== 5. 图例条：正文顶部自动说明「这些颜色代表什么」=====
// 只列出**本页实际出现过**的标记类型（没出现的不占位），所以每篇的图例都不一样。
// 用 data-mdLegend 防重复插入（enhanceMarkdown 可能被重复调用）。
// [检测用的选择器, 图例标签, 样例 class, 样例文字]
// ⚠️ 样例文字必须**站点中立**：这套图例是语法站和 C 语言站共用的。
//    早期写的是语法片段（"省略主语和 be"/"to V"/"did not went"/"汉译英"），
//    到 C 语言页上就变成误导（2026-10-17 发现）。样式靠 class 演示，文字只要是同类语义即可。
const LEGEND_ITEMS = [
  ['.k-rule', '规则结论', 'md-lg-k-rule', '结论'],
  ['.k-key', '要背的形态', 'md-lg-k-key', '形态'],
  ['.k-warn', '禁用 / 易错', 'md-lg-k-warn', '不能这样写'],
  ['.k-conn', '连接词', 'md-lg-k-conn', 'because'],
  ['.k-ex', '例句重点', 'md-lg-k-ex', '重点'],
  ['mark', '作者强调', 'md-lg-mark', '强调'],
  ['del', '错误写法', 'md-lg-del', '错误写法'],
  ['.md-warn', '易错小节', 'md-lg-warn', '易错'],
  ['blockquote.md-caution', '警示块', 'md-lg-caution', '注意'],
  ['.md-quiz', '可点选择题', 'md-lg-quiz', 'A B C D'],
  ['.t-drill', '动笔练习', 'md-lg-drill', '动笔'],
];

function ensureLegend(root, opts) {
  const body = root.querySelector ? root.querySelector('.markdown-body') : null;
  if (!body || body.querySelector('[data-mdLegend]')) return;
  // 导读《如何使用本库》自己就在讲颜色，再插一条是重复
  if (/如何使用本库/.test(body.textContent.slice(0, 400))) return;

  // 高亮功能关掉时（普通档），图例里**不列「作者强调」这一项** ——
  // 正文里已经没有 <mark>，列出来等于告诉用户"有个你看不见的标记"。
  const highlightOn = !(opts && opts.highlight === false);
  const present = [];
  for (const [sel, label, demoCls, demoText] of LEGEND_ITEMS) {
    if (!highlightOn && sel === 'mark') continue;
    if (body.querySelector(sel)) present.push([label, demoCls, demoText]);
  }
  if (present.length < 2) return; // 只用了一两种颜色，不必提示

  const box = document.createElement('div');
  box.className = 'md-legend';
  box.setAttribute('data-mdLegend', '1');
  const head = document.createElement('span');
  head.className = 'md-legend-h';
  head.textContent = '本页标记含义';
  box.appendChild(head);
  for (const [label, demoCls, demoText] of present) {
    const it = document.createElement('span');
    it.className = 'md-legend-i';
    // 样例用同一套 md-lg-* class（markdown.css 单独定义），内容是一段真实语法片段
    const demo = document.createElement('b');
    demo.className = demoCls;
    demo.textContent = demoText;
    it.appendChild(demo);
    const tx = document.createElement('span');
    tx.textContent = label;
    it.appendChild(tx);
    box.appendChild(it);
  }
  body.insertBefore(box, body.firstChild);
}

/* ============ 逐步执行块（:::steps）：一行代码 + 一句人话 ============ */
/**
 * 后端把 `:::steps` 渲染成 `<div class="md-steps" data-steps="[{c,n}…]">`，
 * 这里把它变成"代码行 + 当前行说明 + 上一步/下一步/自动播放"。
 * 目的：让"这行在干什么"跟着执行顺序走，而不是让人对着 20 行代码找重点。
 */
function renderSteps(box) {
  if (box.dataset.stReady) return;
  box.dataset.stReady = '1';

  let rows = [];
  try { rows = JSON.parse(box.dataset.steps || '[]'); } catch (_) { rows = []; }
  if (!rows.length) return;

  const title = box.dataset.title || '';
  box.innerHTML = '';
  box.classList.add('md-steps-ready');

  if (title) {
    const h = document.createElement('div');
    h.className = 'stg-h';
    h.textContent = title;
    box.appendChild(h);
  }

  const codeWrap = document.createElement('div');
  codeWrap.className = 'stg-code';
  const lineEls = [];
  rows.forEach((r, i) => {
    const line = document.createElement('div');
    line.className = 'stg-line';
    const num = document.createElement('span');
    num.className = 'stg-n';
    num.textContent = String(i + 1);
    const txt = document.createElement('span');
    txt.className = 'stg-t';
    txt.textContent = r.c;
    line.appendChild(num);
    line.appendChild(txt);
    codeWrap.appendChild(line);
    lineEls.push(line);
  });
  box.appendChild(codeWrap);

  const note = document.createElement('div');
  note.className = 'stg-note';
  box.appendChild(note);

  const ctl = document.createElement('div');
  ctl.className = 'stg-ctl';
  const prev = document.createElement('button');
  prev.type = 'button'; prev.className = 'stg-btn'; prev.textContent = '← 上一步';
  const next = document.createElement('button');
  next.type = 'button'; next.className = 'stg-btn primary'; next.textContent = '下一步 →';
  const play = document.createElement('button');
  play.type = 'button'; play.className = 'stg-btn ghost'; play.textContent = '▶ 自动播放';
  const cnt = document.createElement('span');
  cnt.className = 'stg-cnt';
  ctl.appendChild(prev); ctl.appendChild(next); ctl.appendChild(play); ctl.appendChild(cnt);
  box.appendChild(ctl);

  let cur = 0;
  let timer = null;

  function paint() {
    lineEls.forEach((el, i) => {
      el.classList.toggle('on', i === cur);
      el.classList.toggle('done', i < cur);
    });
    note.textContent = rows[cur].n || '';
    note.classList.toggle('empty', !rows[cur].n);
    cnt.textContent = (cur + 1) + ' / ' + rows.length;
    prev.disabled = cur === 0;
    next.disabled = cur === rows.length - 1;

    const el = lineEls[cur];
    if (el && el.offsetTop !== undefined) {
      const h = codeWrap.clientHeight;
      const top = el.offsetTop;
      if (top < codeWrap.scrollTop || top > codeWrap.scrollTop + h - 28) {
        codeWrap.scrollTop = Math.max(0, top - h / 2);
      }
    }
  }
  function stop() {
    if (timer) { clearInterval(timer); timer = null; }
    play.textContent = '▶ 自动播放';
    play.classList.remove('playing');
  }

  prev.addEventListener('click', () => { stop(); if (cur > 0) { cur--; paint(); } });
  next.addEventListener('click', () => { stop(); if (cur < rows.length - 1) { cur++; paint(); } });
  play.addEventListener('click', () => {
    if (timer) { stop(); return; }
    if (cur >= rows.length - 1) { cur = 0; paint(); }
    play.textContent = '⏸ 暂停';
    play.classList.add('playing');
    timer = setInterval(() => {
      if (cur >= rows.length - 1) { stop(); return; }
      cur++;
      paint();
    }, 1000);
  });

  paint();
}

/**
 * @param {Document|Element} root
 * @param {{highlight?:boolean}} [opts] highlight:false = 高亮功能关掉（普通档），
 *        图例里不列「作者强调」项。⚠️ 历史调用方（拓展/资料库）不传 = 保持默认（列）。
 */
export function enhanceMarkdown(root = document, opts) {
  // 0. 逐步执行块（:::steps）：先渲染，后面不再当普通代码块处理
  root.querySelectorAll('.markdown-body .md-steps').forEach(renderSteps);

  // 1. 代码块 / 图示：高亮 + 语言标签 + 复制按钮
  root.querySelectorAll('.markdown-body pre').forEach((pre) => {
    if (pre.dataset.mdEnhanced) return;
    pre.dataset.mdEnhanced = '1';
    pre.classList.add('md-pre');

    const code = pre.querySelector('code');

    // 语言标签（marked 会输出 <code class="language-xxx">）
    let lang = '';
    if (code) {
      const m = /language-([\w#+-]+)/.exec(code.className || '');
      if (m) lang = m[1];
    }

    // Mermaid 图：整块替换为 SVG（库按需加载，本页无图则不下载）
    if (lang === 'mermaid') {
      renderMermaidBlock(pre, code);
      return;
    }

    // 字符画图示（无语言标记 + 制表符/箭头 ≥2）：纸面样式 + 对齐修正，不做代码高亮
    const raw = code ? code.textContent : '';
    const isDiagram = !lang && ((raw.match(BOX_CHARS) || []).length >= 2);
    if (isDiagram) pre.classList.add('md-diagram');

    const tag = document.createElement('span');
    tag.className = 'md-lang';
    tag.textContent = isDiagram ? '图示' : (lang || 'CODE').toUpperCase();
    pre.appendChild(tag);

    // 复制按钮（挂在 pre 上，不影响 code.textContent）
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'md-copy-btn';
    btn.textContent = '复制';
    btn.addEventListener('click', async (ev) => {
      ev.stopPropagation();
      const text = code ? code.textContent : pre.textContent;
      try {
        await copyText(text);
        btn.textContent = '已复制';
        btn.classList.add('copied');
      } catch (_) {
        btn.textContent = '复制失败';
      }
      setTimeout(() => {
        btn.textContent = '复制';
        btn.classList.remove('copied');
      }, 1600);
    });
    pre.appendChild(btn);

    if (isDiagram) {
      alignDiagram(code);
      return; // 图示不做语法高亮（避免对制表符乱猜语言）
    }

    // 语法高亮（语言未注册时 highlight.js 会自动降级猜测，失败静默）
    if (code && code.textContent.trim()) {
      try { hljs.highlightElement(code); } catch (_) { /* 忽略 */ }
    }
  });

  // 2. 表格：外包滚动容器，窄屏不再撑破布局
  //    把列数写进 --cols，手机端 CSS 用它算「每列保底 5 个汉字」的整表最小宽度
  //    （见 markdown.css 的 @media (max-width:900px)）。不再按列数硬给 400/480/560，
  //    那样 4 列表明明放得下也要横向滑，5 列又白滚一大截。
  const narrowScreen = typeof window !== 'undefined' && window.innerWidth <= 900;
  // 量英文单词宽度用：canvas 测量不触发重排，比造 span 便宜
  const measureCtx = narrowScreen ? document.createElement('canvas').getContext('2d') : null;
  const longestWordPx = (text, font) => {
    if (!measureCtx) return 0;
    measureCtx.font = font;
    let max = 0;
    // 中文标点/空格都是可断点，切开后逐段量；只关心含 ASCII 字母数字的段
    for (const w of String(text).split(/[\s\u3000，。、；：！？（）()《》【】「」“”‘’,.;:!?/\\|]+/)) {
      if (!/[0-9A-Za-z]/.test(w)) continue;
      const px = measureCtx.measureText(w).width;
      if (px > max) max = px;
    }
    return max;
  };

  root.querySelectorAll('.markdown-body table').forEach((table) => {
    const cols = table.querySelectorAll('thead th').length
      || (table.querySelector('tr') ? table.querySelector('tr').children.length : 0);
    // 拓展阅读的收藏列是 enhance 之后才注入的，这里数到的列数会比实际少一列；
    // ExtensionView 会在注入收藏列后按最终 DOM 重写这个变量（markNarrowColTables）。
    if (cols) table.style.setProperty('--cols', String(cols));
    let wrap = table.parentElement && table.parentElement.classList.contains('md-table-wrap')
      ? table.parentElement : null;
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'md-table-wrap';
      table.parentNode.insertBefore(wrap, table);
      wrap.appendChild(table);
    }

    // 英文列按「本列最长单词」给最小宽度 —— 只保底 5 个汉字的话，
    // environment / September 这种词仍会被 overflow-wrap 从中间劈开。
    // 表头 th 的最小宽度会传递给整列，所以只改 th 一处。
    if (!measureCtx) return;
    const ths = [...table.querySelectorAll('thead th')];
    if (!ths.length) return;
    const cs = getComputedStyle(ths[0]);
    const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    // ⛔ table-cell 的 min-width 是 border-box（Chrome 实测）：必须把左右内边距
    //    20px + 边框 2px 算进去，否则「设 73px 以为给 73px 文字宽」实际只剩 53px，
    //    单词照样被劈开。87 = 5 个汉字(65) + 22，与 CSS 里的保底值对齐。
    const PAD = 22;
    ths.forEach((th, i) => {
      let need = 0;
      for (const tr of table.querySelectorAll('tr')) {
        const cell = tr.children[i];
        if (cell) need = Math.max(need, longestWordPx(cell.textContent || '', font));
      }
      // 内容上限 156px 兜住超长 URL，否则一列能被撑到半屏。+4px 是 canvas 与实际
      // 排版的字距误差余量（字体回退时能差 3~4px）。
      const needW = Math.min(Math.max(need + 4, 65), 156) + PAD;
      if (needW > 87) th.style.minWidth = Math.round(needW) + 'px';
    });
  });

  // 3. 警示内容打标：含「⚠️ / ❌ / 注意 / 易错 / 陷阱」的提示块与标题加 class，上色交给 CSS
  root.querySelectorAll('.markdown-body blockquote').forEach((b) => {
    if (/[\u26A0\u274C]|注意|易错|易混|陷阱|切忌/.test(b.textContent.slice(0, 60))) {
      b.classList.add('md-caution');
    }
  });
  root.querySelectorAll('.markdown-body h1, .markdown-body h2, .markdown-body h3').forEach((h) => {
    if (/易混|易错|陷阱|注意|切忌/.test(h.textContent)) h.classList.add('md-warn');
  });

  // 3b. 粗体语义打标：全库三千多处 **…** 原本全是同一个墨色，读者分不出
  // 「规则结论 / 要背的形态 / 禁用项 / 连接词 / 例句重点」。按上下文判定后交给 CSS 上色。
  // 判定顺序即优先级：先看左邻有没有 ❌✅（最可靠的信号），再按文本特征。
  root.querySelectorAll('.markdown-body strong').forEach((el) => {
    if (el.dataset.mdTagged) return; // enhanceMarkdown 可能被重复调用
    el.dataset.mdTagged = '1';
    const t = (el.textContent || '').trim();
    if (!t) return;
    const prev = el.previousSibling;
    const before = prev && prev.textContent ? prev.textContent.slice(-12) : '';
    // 表格里的粗体不上底色：速查表那几列已经很密，铺底会糊成一片
    const inTable = !!el.closest('td, th');
    let tag = null;
    if (/❌/.test(before)) tag = 'warn';
    else if (/✅/.test(before)) tag = 'key';
    else if (/[不别勿错非禁]|切忌|注意|✗|❌|\bnot\b|\bn't\b|\bnever\b/i.test(t)) tag = 'warn';
    else if (/^(if|when|that|which|who|whom|whose|whether|although|though|unless|until|because|since|as|than|whenever|wherever|however|therefore|but|and|or|so|then|while|where|why|how|what|both|either|neither)\b/i.test(t)) tag = 'conn';
    else if (/\b(to\s+\w+|Ving|Ven|doing|done)\b/.test(t) && /[A-Za-z]/.test(t)) tag = 'key';
    else if (/^[A-Za-z][A-Za-z'’\s-]{0,34}$/.test(t)) tag = 'ex';
    else if (/[\u4e00-\u9fa5]/.test(t)) tag = 'rule';
    if (!tag) return;
    el.classList.add('k-' + tag);
    if (inTable) el.classList.add('k-in-table');
  });

  // 4. 交互练习
  enhanceQuizzes(root);

  // 5. 图例条（要放在最后：它依赖前面几步打好的 class）
  ensureLegend(root, opts);

  // 6. 图片点击放大
  ensureImgViewer();
}

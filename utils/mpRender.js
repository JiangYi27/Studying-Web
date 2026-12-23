/**
 * 正文渲染适配：Web 端 HTML → 小程序 rich-text 可渲染的 HTML
 *
 * Web 端用 marked + DOMPurify 产出带 class 的 HTML，由浏览器 CSS 负责排版；
 * 小程序没有 DOM、也没有 CDN 级 CSS，`<rich-text>` 只认标签白名单 + 内联 style，
 * 因此这里做三件事：
 *   1. 把 class 全部翻译成内联 style（rich-text 不保证支持 class）
 *   2. 处理 rich-text 不支持/无效的标签：a（不可点）、details/summary、pre>code 嵌套
 *   3. 把相对路径图片转成绝对 URL（小程序只认白名单域名的绝对地址）
 *
 * 只做"加法"：不改动 contentModel 的现有输出，Web 端渲染完全不受影响。
 */

// 小程序只认绝对地址，站点资源统一挂在这个域名下（可用环境变量覆盖）
const PUBLIC_BASE = (process.env.PUBLIC_BASE_URL || 'https://yanxishi.cn').replace(/\/+$/, '');

// 正文基础色（与小程序设计系统一致）
const INK = '#2f3e36';
const INK_HEAD = '#17211b';
const INK_MUTED = '#4a5a51';

// ============================================================
// 单位说明（重要）
// 这里一律用 em，不用 px、也不用 rpx：
//   - px 在小程序里是绝对单位，不随屏宽缩放 → 小屏偏大、大屏偏小，正文不适配
//   - rpx 写在 rich-text 的内联样式里不保证被编译
//   - em 相对外层字号，而外层字号由页面 WXSS 用 rpx 指定，于是整篇正文跟着屏宽缩放
// 用法：页面里给正文容器设 `font-size: 32rpx`，下面的数值即相对于它。
// ============================================================
const TEXT = `color:${INK};font-size:1em;line-height:1.85;`;

const TAG_STYLE = {
  h1: `font-size:1.5em;font-weight:600;line-height:1.4;margin:1.1em 0 0.55em;color:${INK_HEAD};`,
  h2: `font-size:1.3em;font-weight:600;line-height:1.45;margin:1.2em 0 0.5em;color:${INK_HEAD};`,
  h3: `font-size:1.15em;font-weight:600;line-height:1.5;margin:1em 0 0.45em;color:${INK_HEAD};`,
  h4: `font-size:1.05em;font-weight:600;line-height:1.55;margin:0.9em 0 0.4em;color:${INK_HEAD};`,
  h5: `font-size:1em;font-weight:600;line-height:1.55;margin:0.8em 0 0.35em;color:${INK_HEAD};`,
  h6: `font-size:0.95em;font-weight:600;line-height:1.55;margin:0.8em 0 0.35em;color:#047857;`,
  p: TEXT + 'margin:0.9em 0;overflow-wrap:break-word;',
  div: TEXT + 'margin:0.9em 0;overflow-wrap:break-word;',
  ul: TEXT + 'margin:0.9em 0;padding-left:1.3em;overflow-wrap:break-word;',
  ol: TEXT + 'margin:0.9em 0;padding-left:1.3em;overflow-wrap:break-word;',
  li: 'margin:0.35em 0;line-height:1.8;color:' + INK + ';overflow-wrap:break-word;',
  blockquote: 'margin:1em 0;padding:0.7em 0.95em;border-left:0.18em solid #10b981;'
    + `background:#f0faf5;color:${INK_MUTED};font-size:0.95em;line-height:1.8;border-radius:0 0.5em 0.5em 0;`,
  // 表格必须限制在屏宽内：rich-text 没有横向滚动，超宽会被直接裁掉。
  //   - auto 布局（非 fixed）：fixed 强制等宽分列，长短差异大的列会被挤断
  //   - 不加横向负外边距：虽然能多抢约 25px，但会把表格撑出 rich-text 容器，
  //     而 rich-text 是否裁掉溢出不可控 —— 宁可留白，不要冒内容被切的风险。
  //     腾空间改用收窄正文卡片内边距（见 reader/doc 的 .content）
  // 下面这套是**窄表**（≤4 列）的舒适值；宽表由 compactWideTables() 再收紧一档。
  table: 'margin:1em 0;width:100%;table-layout:auto;border-collapse:collapse;font-size:0.8em;'
    + 'overflow-wrap:break-word;',
  th: 'border:1px solid #e8ede7;padding:0.45em 0.5em;background:#f0faf5;font-weight:600;'
    + `color:${INK_HEAD};text-align:left;overflow-wrap:break-word;`,
  td: 'border:1px solid #e8ede7;padding:0.45em 0.5em;line-height:1.65;'
    + `color:${INK};overflow-wrap:break-word;`,
  hr: 'border:none;border-top:1px solid #e8ede7;margin:1.4em 0;',
  img: 'max-width:100%;height:auto;border-radius:0.5em;margin:0.8em 0;',
  code: 'font-family:monospace;font-size:0.92em;background:#f2f5f1;color:#b91c1c;'
    + 'padding:0.08em 0.35em;border-radius:0.25em;overflow-wrap:break-word;',
  strong: `font-weight:600;color:${INK_HEAD};`,
  em: 'font-style:italic;',
  del: 'text-decoration:line-through;color:#8a968e;',
  sup: 'font-size:0.75em;',
  sub: 'font-size:0.75em;',
  // 注意：这里不能有 span —— 注入逻辑会把 <span> 的属性整条替换掉，
  // 而链接正好是用 <span style="链接色"> 表示的，加了 span 会把链接样式抹掉。
};

// 代码块单独处理（pre 里再套 code 会重复背景色，rich-text 下很丑）
const PRE_STYLE = 'margin:1em 0;padding:0.85em 1em;background:#1e2a22;color:#e6f1ea;'
  + 'border-radius:0.5em;font-size:0.85em;line-height:1.7;font-family:monospace;'
  + 'white-space:pre-wrap;word-break:break-all;';

const LINK_STYLE = 'color:#047857;text-decoration:underline;';

/** 相对路径 → 绝对 URL（已经是 http(s) / data: 的原样返回） */
function absolutize(url) {
  const u = String(url || '').trim();
  if (!u) return '';
  if (/^(https?:)?\/\//i.test(u) || /^data:/i.test(u)) return u;
  if (u.startsWith('/')) return PUBLIC_BASE + u;
  return PUBLIC_BASE + '/' + u.replace(/^\.\//, '');
}

/** 给标签批量注入内联样式（源码里没有 style，直接覆盖安全） */
function injectStyles(html) {
  let out = html;
  Object.keys(TAG_STYLE).forEach((tag) => {
    const style = TAG_STYLE[tag];
    const re = new RegExp(`<${tag}(\\s[^>]*)?>`, 'gi');
    out = out.replace(re, (whole, attrs) => (style ? `<${tag} style="${style}">` : `<${tag}>`));
  });
  return out;
}

/** 清掉 rich-text 用不上的属性，避免解析异常 */
function stripAttrs(html) {
  return html
    .replace(/\s+(class|id|target|rel|data-line|align|valign)\s*=\s*"[^"]*"/gi, '')
    .replace(/\s+(class|id|target|rel|data-line|align|valign)\s*=\s*'[^']*'/gi, '');
}

/**
 * 宽表（≥ minCols 列）收紧一档字号、内边距，并强制允许断词。
 *
 * 为什么只动宽表：2~3 列的表在多出来的空间里本就该呼吸，一律收紧会显得局促；
 * 而 5 列以上的表在 375 屏上本来就不够用。
 *
 * 实测（375 屏，容器可用宽 351px）—— 三个数值各自解决一个问题：
 *   ① `width:100%` 在 `table-layout:auto` 下只是**下限**，管不住上限。
 *      表格的最小内容宽由各列里最长的"不可断词"决定（如 misunderstanding / was/were）。
 *      实测 6 列表格渲染出来 462px，比容器宽 111px —— rich-text 没有横向滚动，
 *      超出部分直接被裁掉。**这是手机上"表格显示有问题"的真正根因，不是列太多。**
 *      所以必须加 `overflow-wrap:anywhere`：它会让最小内容宽按单字符计算，
 *      表格才真正服从 width:100%。（`overflow-wrap:break-word` 做不到这点 ——
 *      它只在换行时断词，不影响固有尺寸计算。）
 *      用 anywhere 而不是 word-break:break-all —— 后者会**贪婪地**按字符填满每行，
 *      把 `be (is, am, are)` 断成 `be (is, am, a` / `re)`；anywhere 优先在空格处断，
 *      只在"整个词都放不下"时才从词中间断。
 *      写法上 `break-word;anywhere` 是刻意的顺序：老 WebView（iOS < 15.4）不认 anywhere，
 *      会丢掉那条、保留 break-word 兜底；新内核则用后声明的 anywhere。
 *   ② 字号 0.8em → 0.72em：内容整体缩 10%，是最有效的一档。
 *   ③ 内边距 0.5em → 0.34em：实测 6 列每列的内边距+边框约占 13px，
 *      6 列共吃掉约 78px（22% 屏宽），收紧后约省 24px。
 *
 * 改的是 injectStyles 已写好的内联样式串，所以必须跑在它之后。
 */
function compactWideTables(html, minCols = 5) {
  return String(html || '').replace(/<table[\s\S]*?<\/table>/gi, (whole) => {
    const firstRow = /<tr[\s\S]*?<\/tr>/i.exec(whole);
    const cols = firstRow ? (firstRow[0].match(/<t[hd]\b/gi) || []).length : 0;
    if (cols < minCols) return whole;
    return whole
      .replace(/font-size:0\.8em/g, 'font-size:0.72em')
      .replace(/padding:0\.45em 0\.5em/g, 'padding:0.3em 0.34em')
      .replace(/overflow-wrap:break-word/g, 'overflow-wrap:break-word;overflow-wrap:anywhere');
  });
}

/**
 * 主函数：把 Web 端正文 HTML 转成小程序可渲染的 HTML
 * @param {string} html  contentModel.getSectionContent() 返回的 html
 * @param {{stripTitle?:string}} [options] stripTitle 命中时，去掉开头与标题重复的 h1
 *        （小程序详情页导航栏已显示标题，正文再顶一个同级大标题会重复）
 * @returns {string}
 */
function toMpHtml(html, options = {}) {
  let out = String(html || '');
  if (!out.trim()) return '';

  // 0. 去掉与导航栏标题重复的开头 h1
  //    注意：contentModel 会把文件名里的 "01-" 序号前缀从 title 剥掉，但正文 h1 往往还带着，
  //    所以两边都先归一化（去标签 + 去序号前缀 + 去空白）再比对，比不中就不动，避免误删正文。
  if (options.stripTitle) {
    const m = /^\s*<h1[^>]*>([\s\S]*?)<\/h1>\s*/i.exec(out);
    if (m) {
      const norm = (s) => String(s)
        .replace(/<[^>]+>/g, '')
        .replace(/^\s*\d+\s*[-_.、]\s*/, '')
        .replace(/\s+/g, '')
        .trim();
      if (norm(m[1]) === norm(options.stripTitle)) out = out.slice(m[0].length);
    }
  }

  // 1. 代码块：<pre><code class="language-x">…</code></pre> → 单个带样式的 pre
  out = out.replace(
    /<pre>\s*<code[^>]*>([\s\S]*?)<\/code>\s*<\/pre>/gi,
    (whole, code) => `<pre style="${PRE_STYLE}">${code}</pre>`
  );

  // 2. 链接：rich-text 不支持点击跳转，降级为带色文本，保留可读性
  out = out.replace(/<a\s[^>]*href\s*=\s*"([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi,
    (whole, href, text) => `<span style="${LINK_STYLE}">${text}</span>`);

  // 3. rich-text 不支持 details/summary → 退化成普通块
  out = out.replace(/<\/?details[^>]*>/gi, '');
  out = out.replace(/<\/?summary[^>]*>/gi, '');

  // 4. 图片：先补绝对地址，再统一注入样式
  out = out.replace(/<img([^>]*)>/gi, (whole, attrs) => {
    const srcMatch = /src\s*=\s*"([^"]*)"/i.exec(attrs);
    if (!srcMatch) return '';
    const src = absolutize(srcMatch[1]);
    const altMatch = /alt\s*=\s*"([^"]*)"/i.exec(attrs);
    const alt = altMatch ? altMatch[1] : '';
    return `<img src="${src}" alt="${alt}">`;
  });

  // 5. 清属性 → 注入内联样式 → 宽表收敛（必须在注入之后，改的是注入好的样式串）
  out = stripAttrs(out);
  out = injectStyles(out);
  out = compactWideTables(out);

  return out;
}

/** 从 HTML 提取纯文本摘要（列表页预览用） */
function toPlainText(html, limit = 80) {
  const text = String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > limit ? text.slice(0, limit) + '…' : text;
}

// ==================== 大文档分片 ====================
// 背景：拓展知识里有单篇正文 HTML 达 200KB+ 的文档（如「600常见词组」245KB）。
// 小程序的 <rich-text> 一次渲染这么大的内联样式 HTML 会严重卡顿甚至失败，
// 因此按"块级元素的边界"切成若干片，客户端读到哪渲染到哪。

const BLOCK_TAGS = new Set([
  'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li', 'blockquote', 'pre', 'table', 'thead', 'tbody', 'tr', 'div',
  'section', 'article', 'details',
]);
const VOID_TAGS = new Set(['hr', 'br', 'img']);

/**
 * 找出所有安全的切分点，并记录在该点切开时需要补的标签。
 *
 * 两类切分点：
 *   1. 顶层块级元素的起始（补标签为空）
 *   2. 大表格内部的 <tr> 起始（补标签 = 把外层 table/tbody/thead 关掉再重开）
 * 第 2 类必不可少：「600常见词组」整篇就是一张巨型表格，
 * 只认顶层边界等于切不动它（曾实测 245KB 单片，真机必卡）。
 *
 * @returns {{pos:number, open:string, close:string}[]}
 */
function collectSplitCandidates(html) {
  const cands = [];
  const stack = []; // 未闭合的块级标签（含原始起始标签，用于原样重开）
  const re = /<\/?([a-zA-Z][a-zA-Z0-9]*)[^>]*>/g;
  let m;

  while ((m = re.exec(html)) !== null) {
    const raw = m[0];
    const tag = m[1].toLowerCase();
    const isClose = raw.charAt(1) === '/';
    const isVoid = VOID_TAGS.has(tag) || raw.slice(-2) === '/>';

    if (isClose) {
      if (BLOCK_TAGS.has(tag)) {
        for (let i = stack.length - 1; i >= 0; i--) {
          if (stack[i].tag === tag) { stack.length = i; break; }
        }
      }
      continue;
    }
    if (!BLOCK_TAGS.has(tag) && !VOID_TAGS.has(tag)) continue;

    if (isVoid) {
      if (stack.length === 0) cands.push({ pos: m.index, open: '', close: '' });
      continue;
    }

    if (stack.length === 0) {
      cands.push({ pos: m.index, open: '', close: '' });
    } else if (stack[0].tag === 'table' && tag === 'tr') {
      cands.push({
        pos: m.index,
        open: stack.map((s) => s.raw).join(''),
        close: stack.slice().reverse().map((s) => `</${s.tag}>`).join(''),
      });
    }

    stack.push({ tag, raw });
  }
  return cands;
}

/**
 * 按块级边界把 HTML 切成多片（每片都是独立完整的 HTML 片段，可直接交给 rich-text）
 * @param {string} html
 * @param {number} targetSize 每片目标字符数（默认 40KB）
 * @returns {string[]}
 */
function splitHtmlChunks(html, targetSize = 40000) {
  const src = String(html || '');
  if (!src.trim()) return [];
  if (src.length <= targetSize) return [src];

  const cands = collectSplitCandidates(src).filter((c) => c.pos > 0);
  if (!cands.length) return [src]; // 无可切点，整体返回

  const chunks = [];
  let openPrefix = '';
  let start = 0;

  for (const c of cands) {
    const size = (c.pos - start) + openPrefix.length;
    if (size >= targetSize) {
      // 本片到切分点为止，并补上外层标签的闭合
      chunks.push(openPrefix + src.slice(start, c.pos) + c.close);
      start = c.pos;
      openPrefix = c.open; // 下一片重新打开外层标签
    }
  }

  // 尾片：源码从 start 到末尾本身是完整的（含原始闭合标签），
  // 只需补上被切开的外层开启标签，不能再补闭合（否则重复闭合）。
  const tail = openPrefix + src.slice(start);
  if (tail.trim()) chunks.push(tail);

  const cleaned = chunks.filter((c) => c && c.trim());
  return cleaned.length ? cleaned : [src];
}

module.exports = {
  toMpHtml,
  toPlainText,
  splitHtmlChunks,
  absolutize,
  PUBLIC_BASE,
};

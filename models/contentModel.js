const fs = require('fs').promises;
const path = require('path');
const matter = require('gray-matter');
const { Marked } = require('marked');
const DOMPurify = require('isomorphic-dompurify');

// `==高亮==` 扩展语法：marked 9.x 默认不认（那是 GitHub 扩展，依赖 marked-highlight，
// 本项目没装）。这里手写一个 inline tokenizer 补上 —— 规则：
// ① 两端必须都有内容（`==x==`），不解析 `===` 分隔线；② 内容里不能再出现 `==`。
// 加了它之后 `markdown.css` 里既有的 <mark> 样式才真正有内容可渲染。
const markRenderer = {
  name: 'mark',
  level: 'inline',
  start(src) { return src.indexOf('=='); },
  tokenizer(src) {
    // ==内容==：两端非空白、内容里不再出现 ==、后面不接 {（避开 === 分隔线）
    const m = /^==(?!\s)([\s\S]+?)(?<!\s)==(?!\{)/.exec(src);
    if (!m) return undefined;
    const inner = m[1];
    if (inner.includes('==')) return undefined;
    return { type: 'mark', raw: m[0], text: inner.trim(), tokens: this.lexer.inlineTokens(inner.trim()) };
  },
  renderer(token) {
    return `<mark>${this.parser.parseInline(token.tokens)}</mark>`;
  },
};
// 交互练习块 `:::quiz` → <div class="md-quiz">，由前端 md-enhance 变成可点的选项。
// 字段语法（**必须用冒号**，写成 `Q.` / `A.` 会被当续行吞进题面 —— 这个坑踩过）：
//   Q:    题面            A: / B: / C: / D:  选项（2~6 个）
//   ANS:  正确答案        WHY: 解析（可多行，保留 markdown，前端再渲染一次）
//   HINT: 可选提示
function escapeHtml(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const quizRenderer = {
  name: 'quiz',
  level: 'block',
  start(src) { return src.indexOf(':::quiz'); },
  tokenizer(src) {
    const m = /^:::quiz[ \t]*\n([\s\S]*?)\n:::[ \t]*(?:\n|$)/.exec(src);
    if (!m) return undefined;
    return { type: 'quiz', raw: m[0], text: m[1] };
  },
  renderer(token) {
    const buf = {};
    let cur = null;
    const flush = () => {
      if (cur) { buf[cur] = buf[cur].join('\n').replace(/^\n+|\n+$/g, ''); cur = null; }
    };
    for (const raw of token.text.split(/\r?\n/)) {
      const line = raw.replace(/\r$/, '');
      // 关键：字段正则只吃本行（[^\n]*），续行交给 else 追加
      const m = /^(Q|A|B|C|D|E|F|ANS|WHY|HINT):[ \t]*(.*)$/.exec(line);
      if (m) { flush(); cur = m[1]; buf[cur] = m[2] ? [m[2]] : []; }
      else if (cur) buf[cur].push(line);
      else if (line.trim()) { cur = 'Q'; buf.Q = [line]; }
    }
    flush();
    if (!buf.Q) return '';
    const opts = [];
    for (const k of ['A', 'B', 'C', 'D', 'E', 'F']) if (buf[k] !== undefined) opts.push([k, buf[k]]);
    if (opts.length < 2) return ''; // 选项不足，放弃渲染（宁可不显示，别显示坏题）
    return '<div class="md-quiz" data-ans="' + escapeHtml(buf.ANS) + '" data-why="' + escapeHtml(buf.WHY) + '">'
      + (buf.HINT ? '<p class="mq-hint">' + escapeHtml(buf.HINT) + '</p>' : '')
      + '<p class="mq-stem">' + escapeHtml(buf.Q) + '</p>'
      + '<div class="mq-opts">'
      + opts.map(([k, v]) => '<div class="mq-o" data-k="' + k + '"><span class="mq-key">' + k + '</span><span class="mq-t">' + escapeHtml(v) + '</span></div>').join('')
      + '</div><div class="mq-why"></div></div>';
  },
};

// 逐步执行块 `:::steps` → <div class="md-steps" data-steps="[{c,n}…]">
// 前端 md-enhance 把它渲染成"一行代码 + 一句人话"，点下一步逐行高亮（2026-10-17）。
// 语法：每行 `代码 :: 这行在干什么`，分隔符用 `::`（C 里没有 `::`，不会误切）
//   :::steps 求 1+2+…+10
//   int sum = 0;                 :: 准备一个盒子，先装 0
//   for (int i = 1; i <= 10; i++) :: 从 1 数到 10
//       sum += i;                :: 把当前的 i 加进盒子
//   :::
const stepsRenderer = {
  name: 'steps',
  level: 'block',
  start(src) { return src.indexOf(':::steps'); },
  tokenizer(src) {
    const m = /^:::steps[ \t]*([^\n]*)\n([\s\S]*?)\n:::[ \t]*(?:\n|$)/.exec(src);
    if (!m) return undefined;
    return { type: 'steps', raw: m[0], title: m[1].trim(), text: m[2] };
  },
  renderer(token) {
    const rows = [];
    for (const raw of token.text.split(/\r?\n/)) {
      if (!raw.trim()) continue;
      const idx = raw.indexOf('::');
      const code = (idx >= 0 ? raw.slice(0, idx) : raw).replace(/\s+$/, '');
      const note = idx >= 0 ? raw.slice(idx + 2).trim() : '';
      if (!code.trim()) continue;
      rows.push({ c: code, n: note });
    }
    if (!rows.length) return '';
    return '<div class="md-steps" data-steps="' + escapeHtml(JSON.stringify(rows)) + '"'
      + (token.title ? ' data-title="' + escapeHtml(token.title) + '"' : '')
      + '></div>';
  },
};

// 本文件统一用这个带扩展的实例渲染（不再用 marked()），避免改动全局 marked 行为
const md = new Marked({ gfm: true, breaks: true });
md.use({ extensions: [markRenderer, quizRenderer, stepsRenderer] });

const defaultContentRoot = path.join(__dirname, '../knowledge/grammar');
let cachedChapters = null;
let cachedRoot = null;
let sectionIndex = null;  // 用于 O(1) 查找的索引

// 站点化：根据站点 key 解析内容根目录（统一在 knowledge/ 下按站点分目录）
function getContentRoot(siteKey) {
  const key = siteKey || 'grammar';
  return path.join(__dirname, '../knowledge', key);
}

function getContentRootFor(site) {
  if (site && site.contentRoot) {
    return path.join(__dirname, '..', site.contentRoot);
  }
  return getContentRoot(site && site.key);
}

// 章节默认归属的模块名（_meta.md 里没写 module 时用这个）。
// ⚠️ 改这个值要同步 frontend/src/router.js 里路由的 meta.courseModule。
const DEFAULT_MODULE = '语法';

/**
 * 递归读取 knowledge/<site>/ 目录，构建章节树和查找索引
 * @param {object} site
 * @param {string} [module] 只要这个模块的章节；**不传 = 返回全部**（向后兼容）
 */
async function buildStructure(site, module) {
  const contentRoot = getContentRootFor(site);
  if (cachedRoot === contentRoot && cachedChapters) return filterByModule(cachedChapters, module);
  const chapters = [];
  const entries = await fs.readdir(contentRoot, { withFileTypes: true });
  // ⚠️ 2026-12-23：原来只过滤「是不是目录」，knowledge/ 下**任何**子目录都会被当成一个章节。
  //    「词类 - 副本」此前一直在后台和课程页显示成多余章节（已归档到 archive/）。
  //    判据：目录里必须至少有一个 .md 小节 —— 没有正文的不可能是章节。
  //    ⚠️ 不能改成「必须有 _meta.md」：knowledge/extension 与 extension-mp 下 7 个
  //    真实章节全都没有 _meta.md（靠目录名兜底排序），要求它会把这 7 章直接删掉。
  const dirEntries = [];
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    let hasMd = false;
    try {
      const files = await fs.readdir(path.join(contentRoot, e.name));
      hasMd = files.some((f) => f.endsWith('.md'));
    } catch (_) { continue; }   // 读不了（权限/竞态删除）就当不是章节
    if (hasMd) dirEntries.push(e);
  }

  // 章节顺序：读每个目录下的 _meta.md（front-matter: chapterOrder / chapterTitle / group）。
  // 目录本身没有 front-matter 可读，所以用一个元数据文件承载；没有 _meta.md 的目录排在最后。
  // group：目录树里的**阶段分组**（入门 / 基础 / 核心 / 实战与工具）。
  //        只影响侧边栏怎么展示，不影响章节顺序与权限；不写就是空串，前端归到「其他」。
  const dirMetas = [];
  for (const dir of dirEntries) {
    let order = null;
    let title = null;
    let mod = null;
    let grp = '';
    try {
      const fm = matter(await fs.readFile(path.join(contentRoot, dir.name, '_meta.md'), 'utf-8')).data || {};
      if (typeof fm.chapterOrder === 'number') order = fm.chapterOrder;
      if (fm.chapterTitle) title = String(fm.chapterTitle);
      // module：把「不同的课程」在同一 contentRoot 下分组（语法 / 翻译 …）。
      // 不写就归入 DEFAULT_MODULE。⚠️ 改模块名要同步 frontend/src/router.js 的
      // 路由 meta.courseModule，两边对不上会筛出 0 章。
      if (fm.module) mod = String(fm.module);
      if (fm.group) grp = String(fm.group);
    } catch (e) { /* 没有 _meta.md，按名称兜底 */ }
    dirMetas.push({ dir, order, title, mod, grp });
  }
  dirMetas.sort((a, b) => {
    const ao = a.order === null ? Number.MAX_SAFE_INTEGER : a.order;
    const bo = b.order === null ? Number.MAX_SAFE_INTEGER : b.order;
    if (ao !== bo) return ao - bo;
    return a.dir.name.localeCompare(b.dir.name);
  });

  // 构建 O(1) 查找索引
  sectionIndex = new Map();
    for (const { dir, title, mod, grp } of dirMetas) {
      const chapterId = dir.name.replace(/^\d+[-_]/, '');
      const chapter = {
        id: chapterId,
        title: title || dir.name.replace(/^\d+[-_]/, ''),
        module: mod || DEFAULT_MODULE,
        group: grp || '',
        folder: dir.name,
        sections: []
      };
    const files = await fs.readdir(path.join(contentRoot, dir.name));
    const mdFiles = files.filter(f => f.endsWith('.md') && f !== '_meta.md');

    // 小节顺序：优先 front-matter 的 order，其次按文件名
    const withOrder = [];
    for (const f of mdFiles) {
      let order = null;
      try {
        const fm = matter(await fs.readFile(path.join(contentRoot, dir.name, f), 'utf-8')).data || {};
        if (typeof fm.order === 'number') order = fm.order;
      } catch (e) { /* 读失败就退回文件名排序 */ }
      withOrder.push({ f, order });
    }
    withOrder.sort((a, b) => {
      const ao = a.order === null ? Number.MAX_SAFE_INTEGER : a.order;
      const bo = b.order === null ? Number.MAX_SAFE_INTEGER : b.order;
      if (ao !== bo) return ao - bo;
      return a.f.localeCompare(b.f);
    });

    for (const { f } of withOrder) {
      const sectionId = `${dir.name}/${f}`;
      const sectionData = {
        id: sectionId,
        chapterId: dir.name,
        title: f.replace(/^\d+[-_]/, '').replace('.md', ''),
        sourceFile: path.join(contentRoot, dir.name, f)
      };
      chapter.sections.push(sectionData);
      // 建立索引用于 O(1) 查找
      sectionIndex.set(sectionId, sectionData);
    }
    chapters.push(chapter);
  }
  cachedChapters = chapters;
  cachedRoot = contentRoot;
  return filterByModule(chapters, module);
}

// 按模块筛章节。⚠️ 过滤只作用于**返回值**，绝不改 cachedChapters ——
// 缓存存的是全量，多个模块页面要共用它。
function filterByModule(chapters, module) {
  if (!module) return chapters;
  return chapters.filter((c) => c.module === module);
}

// 获取单个小节完整内容（HTML正文、代码块等）
// 使用 Map 索引实现 O(1) 查找
// opts.highlight === false：**不渲染 `==高亮==`**（普通档）。默认 true（渲染）。
//   ⚠️ 关掉的方式是"渲染后把 <mark> 还原为纯文本"，而不是改模块级 md 实例的扩展 ——
//      md 是单例、被所有请求共用，动态改扩展会串号（VIP 请求把普通用户的配置带过去）。
async function getSectionContent(sectionId, site, opts) {
  await buildStructure(site); // 确保索引已构建
  const sec = sectionIndex.get(sectionId);
  if (!sec) {
    throw new Error('小节未找到');
  }
  const raw = await fs.readFile(sec.sourceFile, 'utf-8');
  const { content } = matter(raw); // 支持 front-matter（可选）
  let html = DOMPurify.sanitize(md.parse(content), {
    // `mark` 是 `==高亮==` 的渲染目标（markdown.css 已有它的样式）。
    // 早期漏了它 → 就算正文里写了 ==高亮==，marked 产出的 <mark> 会被剥掉，页面上什么都不显示。
    ALLOWED_TAGS: ['h1','h2','h3','h4','h5','h6','p','br','hr','a','img','ul','ol','li','blockquote','pre','code','span','div','table','thead','tbody','tr','th','td','strong','em','del','sup','sub','details','summary','mark'],
    ALLOWED_ATTR: ['href','src','alt','title','class','id','target','rel','colspan','rowspan','data-line'],
    ALLOW_DATA_ATTR: true,
  });
  // 普通档：高亮功能整个关掉 —— 去掉 <mark> 标签但**保留内部文字**
  //（不能连文字一起删，那是正文；只是不再给它高亮样式/不再出现在图例里）。
  if (opts && opts.highlight === false) {
    html = html.replace(/<\/?mark\b[^>]*>/gi, '');
  }
  // 提取代码块（支持任意语言）
  const codeRegex = /<pre><code(?: class="language-[^"]*")?>([\s\S]*?)<\/code><\/pre>/g;
  const codeExamples = [];
  let match;
  while ((match = codeRegex.exec(html)) !== null) {
    codeExamples.push(match[1]);
  }
  // 正文第一行 `# …` 就是页面标题，但它和前端按文件名渲染的 <h2> 是两块重复的大标题，
  // 而且 clang 的 H1 写成「章名 · 节名」，撞上本身自带「·」的节名
  // （老手坑·类型与内存）就变成「排错与速查 · 老手坑·类型与内存」—— 一长串两个点。
  // 这里把首行 H1 摘出来：前半段做页头眉标，后半段做主标题，正文里不再重复渲染。
  // 语法站的 H1 没有章名（就是节名），眉标留空，主标题用 H1 原文 —— 比文件名更完整
  // （如 H1「定语从句（形容词从句）」vs 文件名「定语从句」）。
  let chapterTitle = '';
  let pageTitle = '';
  const h1m = html.match(/^\s*<h1[^>]*>([\s\S]*?)<\/h1>\s*/);
  if (h1m) {
    const plain = h1m[1]
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
      .trim();
    const cut = plain.indexOf(' · ');
    if (cut > 0) {
      chapterTitle = plain.slice(0, cut).trim();
      pageTitle = plain.slice(cut + 3).trim();
    } else {
      pageTitle = plain;
    }
    html = html.replace(h1m[0], '');
  }
  return {
    title: pageTitle || sec.title,
    chapterTitle,
    html: html,
    codeExamples: codeExamples
  };
}

// ==================== 搜索索引缓存 ====================
// 首次搜索时按“内容根目录”构建一次全文索引，之后命中直接复用，
// 避免每次查询都重新全量读盘所有 md 文件。
// 失效策略：仅当 clearCache() 被调用（内容变更后热加载）时清空重建。
const searchIndexCache = new Map(); // contentRoot -> entries[]

async function buildSearchIndex(site) {
  const entries = [];
  // 复用真实 site 对象走 buildStructure，正确处理相对内容目录（knowledge/c 等）
  const chapters = await buildStructure(site);
  for (const ch of chapters) {
    for (const sec of ch.sections) {
      const raw = await fs.readFile(sec.sourceFile, 'utf-8');
      entries.push({
        sectionId: sec.id,
        title: sec.title,
        chapter: ch.title,
        module: ch.module,
        // 全文小写化一次，查询时同样小写化即可快速命中
        haystack: raw.toLowerCase(),
        // 保留原始大小写用于展示片段
        snippet: raw.substring(0, 100) + '...',
      });
    }
  }
  return entries;
}

/**
 * 全文搜索
 * @param {string} query
 * @param {object} site
 * @param {string} [module] 只在该模块内搜；不传 = 全站
 * @param {{denyModules?:string[]}} [opts] denyModules：把这些模块的命中排除掉
 *        （VIP 门控用 —— 管理员/会员照常搜，普通账号不该从搜索里"翻出"VIP 课程）
 */
async function searchContent(query, site, module, opts) {
  const q = String(query || '').toLowerCase();
  if (!q) return [];
  const deny = (opts && Array.isArray(opts.denyModules)) ? opts.denyModules : null;
  const contentRoot = getContentRootFor(site);
  let entries = searchIndexCache.get(contentRoot);
  if (!entries) {
    entries = await buildSearchIndex(site);
    searchIndexCache.set(contentRoot, entries);
  }
  return entries
    .filter((e) => e.haystack.includes(q))
    // 翻译页不该搜出语法章节的结果（点进去会跳到本页目录里没有的章节）
    .filter((e) => !module || e.module === module)
    .filter((e) => !(deny && deny.includes(e.module)))
    .map((e) => ({
      sectionId: e.sectionId,
      title: e.title,
      chapter: e.chapter,
      snippet: e.snippet,
    }));
}

// 手动清除缓存（用于热加载，可选）
function clearCache() {
  cachedChapters = null;
  cachedRoot = null;
  sectionIndex = null;  // 同时清除查找索引
  searchIndexCache.clear();
}

module.exports = { buildStructure, getSectionContent, searchContent, clearCache, DEFAULT_MODULE };

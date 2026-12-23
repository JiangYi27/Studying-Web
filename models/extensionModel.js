const fs = require('fs').promises;
const fsSync = require('fs');
const path = require('path');
const mammoth = require('mammoth');
const WordExtractor = require('word-extractor');
const { marked } = require('marked');
const DOMPurify = require('isomorphic-dompurify');

const SANITIZE_OPTS = {
  ALLOWED_TAGS: ['h1','h2','h3','h4','h5','h6','p','br','hr','a','img','ul','ol','li','blockquote','pre','code','span','div','table','thead','tbody','tr','th','td','strong','em','del','sup','sub','details','summary','iframe'],
  ALLOWED_ATTR: ['href','src','alt','title','class','id','target','rel','colspan','rowspan','data-line','style'],
  ALLOW_DATA_ATTR: true,
};

// 设置 marked 选项：安全渲染
marked.setOptions({
  breaks: true,
  gfm: true,
});

const extensionRoot = path.join(__dirname, '..', 'knowledge', 'extension');

/**
 * 手机版覆盖目录（2026-10-01 新增）
 *
 * 背景：拓展知识文档是按**电脑屏幕**宽度写的 —— 表格动辄 6~7 列，
 * 在小程序 rich-text 里必然折行。但反过来为手机精简源文件，
 * 电脑上又会变得很空旷（电脑宽，本来放得下）。
 *
 * 所以拆成两套：
 *   knowledge/extension/     电脑版 —— 网站与后台管理，保持原样（**权威源**）
 *   knowledge/extension-mp/  手机版 —— 只放「需要为手机精简」的同名文件
 *
 * 规则：同名即覆盖，查不到就自动回落到电脑版。
 *   · 目录结构与 extension/ 完全一致（english/xxx.md → extension-mp/english/xxx.md）
 *   · 列表也以电脑版为准 → 只适配了一部分文件时，其余照常显示，不会"少文件"
 *   · 只在 mp 请求路径上生效，网站端一行不受影响
 *
 * 为什么不做"手机版并列存全量"：那样每加一篇文档要记得加两处，
 * 迟早两端文件对不上；覆盖式只有"改动过的那几篇"存在，天然不会漂移。
 */
const extensionMpRoot = path.join(__dirname, '..', 'knowledge', 'extension-mp');

/** 变体归一：目前只有 ''（电脑版/默认）与 'mp'（手机版） */
function normalizeVariant(variant) {
  return String(variant || '').trim().toLowerCase() === 'mp' ? 'mp' : '';
}

// 站点 -> 拓展知识分类（目录）映射（可被后台管理改写，持久化于 config/extension-categories.json）
// 每个站点可挂多个分类，前端按分类分 Tab / 分组展示。
//
// ⚠️ 这里的 `dir` 必须与线上 config/extension-categories.json 保持一致 ——
//    它只是"配置文件丢了/坏了"时的兜底。
// ⚠️ `key` 是**内部标识**，不是路径：前端把「上次看的分类」存在 localStorage 里。
//    2026-10-04 重组为四块（必背知识 / 翻译技巧 / 口语表达 / 题型技巧）；
//    同时删掉了「备考真题」(papers) 与「语法手册」(pdf, 带 library 资料库标记) 两个分类 ——
//    前端 ExtensionView 里 `cat.key === 'papers'` 的"去做真题"判断随之失效（不再有命中项）。
//    2026-10-06 把「必背知识」拆成两块 —— 必背知识（要主动背的 14 篇表格）
//    + 了解即可（认识就行的 5 篇：国家城市人名 / 组织缩写品牌 / 节日文化 /
//    学术专业词 / 英美拼写差异）。**前端 localStorage 里存的旧 key 是 'must-know'，
//    它仍然有效**（只是内容少了 5 篇），所以拆分不会让用户"进错分类"。
//    → 改 key 前先看 ExtensionView.vue，别顺手改。
const DEFAULT_SITE_CATEGORIES = {
  grammar: [
    { key: 'must-know', label: '必背知识', dir: 'must-know' },
    { key: 'know-only', label: '了解即可', dir: 'know-only' },
    { key: 'question-types', label: '题型技巧', dir: 'question-types' },
    { key: 'writing', label: '作文', dir: 'writing' },
    {
      key: 'translation',
      label: '翻译技巧',
      dir: 'translation',
      // 分类顶端的「新手怎么学」提示（2026-10-07 加）。前端 ExtensionView 读 cat.guide 渲染；
      // 结构：{ title, sub, stages:[{name,range,desc}], tip }。
      // ⚠️ 权威副本在 config/extension-categories.json —— 这份只是配置文件损坏时的兜底，改的时候两处一起改。
      // 2026-12-03：翻译技巧、口语表达移到最后（必背 → 了解 → 题型 → 作文 → 翻译 → 口语）。
      guide: {
        title: '10 篇，按翻译顺序学',
        sub: '先骨架、再修饰、后变通，四步走完拿到中文就知道怎么下笔。',
        stages: [
          { name: '① 立住骨架', range: '01–03', desc: '补主语补谓语、一句两个动词、藏起来的被动' },
          { name: '② 摆对修饰', range: '04–05', desc: '“的”字三种译法、形容词与定语该放哪' },
          { name: '③ 换词变通', range: '06–08', desc: '同一个词不重复、该增该删、词性与正反' },
          { name: '④ 长句与应急', range: '09–10', desc: '拆句合句、数字与四字格、不会的词怎么绕' },
        ],
        tip: '每篇 5～8 分钟。卡在哪一句就翻对应那一篇，不必从头看。',
      },
    },
    { key: 'speaking', label: '口语表达', dir: 'speaking' },
  ],
};

const categoryConfigPath = path.join(__dirname, '..', 'config', 'extension-categories.json');

// 加载分类配置：优先读配置文件（后台可改），不存在时使用内置默认
function loadCategories() {
  try {
    const raw = fsSync.readFileSync(categoryConfigPath, 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  } catch (_) { /* 无配置文件或损坏，走默认 */ }
  return JSON.parse(JSON.stringify(DEFAULT_SITE_CATEGORIES));
}

// 写回分类配置（后台增删改分类后调用）
function saveCategories() {
  fsSync.mkdirSync(path.dirname(categoryConfigPath), { recursive: true });
  fsSync.writeFileSync(categoryConfigPath, JSON.stringify(SITE_CATEGORIES, null, 2), 'utf8');
}

let SITE_CATEGORIES = loadCategories();

// 站点 key 白名单（由映射表的键生成，避免 hardcode 遗漏）
const ALLOWED_SITES = Object.keys(SITE_CATEGORIES);

function getSiteCategories(site) {
  site = String(site || '').trim();
  return SITE_CATEGORIES[site] || SITE_CATEGORIES.grammar;
}

// 定位某站点某分类的真实目录（新分类目录必须位于 extensionRoot 内）
function getCategoryDir(site, key) {
  site = String(site || '').trim();
  key = String(key || '').trim();
  if (!ALLOWED_SITES.includes(site)) throw new Error('站点不存在');
  const cat = (SITE_CATEGORIES[site] || []).find((c) => c.key === key);
  if (!cat) throw new Error('分类不存在');
  return path.join(extensionRoot, cat.dir);
}

// 新建分类：label 必填；dir 省略时自动生成 cat_<N>；新目录必须位于 extensionRoot 内
function createCategory(site, { label, dir } = {}) {
  site = String(site || '').trim();
  label = String(label || '').trim();
  if (!ALLOWED_SITES.includes(site)) throw new Error('站点不存在');
  if (!label) throw new Error('分类名称不能为空');
  const cats = SITE_CATEGORIES[site] || (SITE_CATEGORIES[site] = []);
  if (cats.some((c) => c.label === label)) throw new Error('该分类名称已存在');
  let dirName = String(dir || '').trim();
  if (!dirName) {
    // 自动生成目录名时按站点加前缀，避免跨站点（如 c / grammar）建相同序号 cat_N 撞目录
    let n = 1;
    while (cats.some((c) => c.dir === site + '_cat_' + n)) n++;
    dirName = site + '_cat_' + n;
  }
  if (!/^[A-Za-z0-9_-]+$/.test(dirName)) throw new Error('目录名仅支持字母、数字、下划线和中划线');
  if (cats.some((c) => c.dir === dirName)) throw new Error('该目录名已存在');
  const target = path.resolve(extensionRoot, dirName);
  if (target !== extensionRoot && !target.startsWith(extensionRoot + path.sep)) {
    throw new Error('非法目录');
  }
  const cat = { key: dirName, label, dir: dirName };
  cats.push(cat);
  fsSync.mkdirSync(target, { recursive: true });
  saveCategories();
  clearCache(site); // 分类结构变了，列表缓存需失效
  return cat;
}

// 重命名分类（仅改展示名称，目录不变）
function renameCategory(site, key, label) {
  site = String(site || '').trim();
  key = String(key || '').trim();
  label = String(label || '').trim();
  if (!label) throw new Error('分类名称不能为空');
  const cats = SITE_CATEGORIES[site];
  if (!cats) throw new Error('站点不存在');
  const cat = cats.find((c) => c.key === key);
  if (!cat) throw new Error('分类不存在');
  if (cats.some((c) => c.label === label && c.key !== key)) throw new Error('该分类名称已存在');
  cat.label = label;
  saveCategories();
  clearCache(site); // 展示名称变了，列表缓存需失效
  return cat;
}

// 删除分类：仅允许删除空分类（目录下还有文档时拒绝）
function deleteCategory(site, key) {
  site = String(site || '').trim();
  key = String(key || '').trim();
  const cats = SITE_CATEGORIES[site];
  if (!cats) throw new Error('站点不存在');
  const idx = cats.findIndex((c) => c.key === key);
  if (idx < 0) throw new Error('分类不存在');
  const cat = cats[idx];
  const dirPath = path.join(extensionRoot, cat.dir);
  let entries = [];
  try { entries = fsSync.readdirSync(dirPath); } catch (_) { /* 目录不存在视为空 */ }
  if (entries.length) throw new Error('该分类下还有文档，请先移动或删除其中的文档');
  cats.splice(idx, 1);
  saveCategories();
  clearCache(site); // 分类结构变了，列表缓存需失效
}

// 把文档从一个分类移动到另一个分类（同分类为无操作）
async function moveDoc(site, file, fromKey, toKey) {
  site = String(site || '').trim();
  fromKey = String(fromKey || '').trim();
  toKey = String(toKey || '').trim();
  const cats = SITE_CATEGORIES[site];
  if (!cats) throw new Error('站点不存在');
  const from = cats.find((c) => c.key === fromKey);
  const to = cats.find((c) => c.key === toKey);
  if (!from || !to) throw new Error('分类不存在');
  if (fromKey === toKey) return;
  const safeFile = path.basename(String(file));
  if (!safeFile || safeFile.includes('..') || /[\\/]/.test(String(file))) throw new Error('非法文件名');
  const srcPath = path.join(extensionRoot, from.dir, safeFile);
  const dstPath = path.join(extensionRoot, to.dir, safeFile);
  try { await fs.access(srcPath); } catch (_) { throw new Error('源文件不存在'); }
  try {
    const st = await fs.stat(dstPath);
    if (st.isFile()) throw new Error('目标分类下已存在同名文件');
  } catch (e) {
    if (e && e.code !== 'ENOENT') throw e; // ENOENT = 目标不存在，可正常移动
  }
  await fs.rename(srcPath, dstPath);
  clearCache(site);
}

// 兼容旧引用：返回站点第一个分类目录
// （兜底值只在"该站点一个分类都没有"时用到，实际上不可能 —— ALLOWED_SITES 就是从分类表来的。
//   2026-10-01 目录整理时顺手把这里的旧名 cat_1 换掉，免得将来 grep 到它以为还有遗留。）
function getSiteDir(site) {
  const cats = getSiteCategories(site);
  return path.join(extensionRoot, (cats[0] || { dir: 'must-know' }).dir);
}

/* ---------- 管理端：重命名文档 / 读取文档内容 / 更新文档内容 ---------- */

// 重命名文档（在同一分类目录内改名；显示名 = 文件名去掉扩展名，改名即同步全部位置）
async function renameDoc(site, { from, newName }) {
  site = String(site || '').trim();
  const fromName = path.basename(String(from));
  const toName = String(newName || '').trim();
  if (!fromName || fromName.includes('..') || /[\\/]/.test(String(from))) throw new Error('非法文件名');
  if (!toName || toName.includes('..') || /[\\/:*?"<>|\x00-\x1f]/.test(toName)) {
    throw new Error('文件名不能含特殊字符');
  }
  if (!SUPPORTED_RE.test(toName)) throw new Error('仅支持 .docx/.doc/.md/.pdf 文件重命名');
  const found = await resolveDoc(site, fromName, null);
  if (!found) throw new Error('文件不存在');
  // found.dir 已是完整绝对目录（resolveDoc 内部已 join extensionRoot），不能再次拼接 extensionRoot
  const dstPath = path.join(found.dir, toName);
  if (dstPath === found.filePath) return; // 新旧文件名相同，无需操作
  try {
    const st = await fs.stat(dstPath);
    if (st.isFile()) throw new Error('该文件名已存在');
  } catch (e) {
    if (!(e && e.code === 'ENOENT')) throw e; // ENOENT = 目标不存在，可安全重命名
  }
  await fs.rename(found.filePath, dstPath);
  clearCache(site);
}

// 读取文档内容：仅 Markdown 可在线编辑（返回 type:'md' + content）；Word/PDF 返回 type:'binary'
async function readDocContent(site, fileName) {
  const safeId = path.basename(String(fileName));
  if (!safeId || safeId.includes('..') || /[\\/]/.test(String(fileName))) throw new Error('非法文件名');
  const found = await resolveDoc(site, safeId, null);
  if (!found) throw new Error('文件不存在');
  if (MD_RE.test(safeId)) {
    const content = await fs.readFile(found.filePath, 'utf8');
    return { type: 'md', fileName: safeId, content };
  }
  return { type: 'binary', fileName: safeId };
}

// 更新文档内容：仅 Markdown
async function updateDocContent(site, fileName, content) {
  const safeId = path.basename(String(fileName));
  if (!safeId || safeId.includes('..') || /[\\/]/.test(String(fileName))) throw new Error('非法文件名');
  if (!MD_RE.test(safeId)) throw new Error('仅 Markdown 文档可在线编辑');
  // ⛔ 防写空：必须显式传字符串。漏传/传 null/undefined 一律拒绝，
  //    否则会把整篇文档静默清成 0 字节（历史事故根因）。
  //    ⚠️ 有意清空必须显式传空串 ''，不要用 `content || ''` 把 undefined 也吞成空。
  if (typeof content !== 'string') throw new Error('内容参数缺失：拒绝写入（如需清空请显式传空字符串）');
  const found = await resolveDoc(site, safeId, null);
  if (!found) throw new Error('文件不存在');
  await fs.writeFile(found.filePath, content, 'utf8');
  clearCache(site);
}

// 后台管理用：列出所有站点的所有文档（扁平）
async function listAll(username, opts) {
  const all = [];
  for (const site of ALLOWED_SITES) {
    const cats = await list(site, username, undefined, opts); // 分类结构（已按档位过滤）
    for (const cat of cats) {
      for (const doc of cat.docs) {
        all.push({
          ...doc,
          dir: cat.dir,
          categoryKey: cat.key,
          categoryLabel: cat.label,
          site,
        });
      }
    }
  }
  return all;
}

/* ==================== VIP 分档（拓展知识） ====================
 *
 * ⚠️ 为什么把过滤放在**返回值**而不是缓存里：
 *    `cachedList` 的 key 是 `site|username|variant` —— 如果按档位过滤后再进缓存，
 *    要么得把档位拼进 key（同一个分类要为每个档位各存一份），要么就会**串号**
 *    （VIP 存进去的列表，普通用户读出来是同一份）。所以缓存永远存**全量**，
 *    过滤只发生在返回给调用方之前 —— 与 `contentModel.buildStructure` 同一模式。
 */

/** 把分类数组按"免费分类 key 清单"过滤；不传 freeKeys（非数组）= 不过滤（全开） */
function filterByFreeCategories(categories, freeKeys) {
  if (!Array.isArray(freeKeys)) return categories;
  const allow = new Set(freeKeys);
  return categories.filter((c) => allow.has(c.key));
}

/**
 * 某个文档所在目录属于哪个分类。
 * dir 有两种来源：普通/手机版分类是 `extensionRoot|extensionMpRoot + <cat.dir>`（绝对路径），
 */
function categoryKeyOfDir(site, dir) {
  const segs = String(dir || '').split(/[\\/]/);
  const cats = getSiteCategories(site) || [];
  const hit = cats.find((c) => segs.includes(c.dir));
  return hit ? hit.key : '';
}

/** 该文档是否允许当前档位直取正文（拿不到分类归属时不拦，例如非分类目录） */
function isCategoryAllowed(site, dir, freeKeys) {
  if (!Array.isArray(freeKeys)) return true;
  const key = categoryKeyOfDir(site, dir);
  if (!key) return true;
  return freeKeys.includes(key);
}

/* ==================== 试读截断（拓展知识 20%） ====================
 *
 * 普通用户每篇只能看前 N%（默认 20%），VIP 看全文。
 * 为什么在**源码层**截断而不是渲染后切 HTML：
 *   HTML 里带标签，按字符切会切坏 `<table>` / `<strong>` 等，得到一个残缺页面；
 *   Markdown 源码按**块边界**切，保证不会切坏 `|表格|` / `**粗体` 这类跨行结构。
 *
 * 对齐策略：先把源码按**空行**切成 block（段落 / 列表 / 表格 / 标题各自成块），
 *   再逐块累加有效字符，找到**首个使累计 >= 目标字数**的块，切到该块结束。
 *   → 边界永远落在块之间，不会切坏块内语法；
 *   → 不会像"逐行回退找空行"那样把 20% 切得只剩一个标题（短块连续时会退太远）。
 * 目标字数按**去空白后的字符数**算（与"按字数占比"的语义一致）。
 */

/** 统计 markdown 源码的有效字符数（忽略空白，避免把空行算进占比） */
function countEffectiveChars(src) {
  return String(src || '').replace(/\s+/g, '').length;
}

/**
 * 按字符占比截断 markdown 源码。ratio >= 1 或非法 → 原样返回。
 * 返回 { markdown, truncated, ratio }，调用方据此决定是否加"试读"提示。
 */
function truncateMarkdown(src, ratio) {
  const text = String(src || '');
  const r = Number(ratio);
  if (!Number.isFinite(r) || r >= 1 || r <= 0) return { markdown: text, truncated: false, ratio: 1 };
  const total = countEffectiveChars(text);
  if (total <= 0) return { markdown: text, truncated: false, ratio: 1 };
  const target = Math.max(1, Math.floor(total * r));

  // 按空行切块，同时记录**每块结束的行号**（用于切片时保留原格式）。
  const lines = text.split('\n');
  const blocks = []; // { chars, endLine }  endLine = 该块最后一行的行号（含）
  let curChars = 0;
  let curEnd = -1;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (line.trim() === '') {
      // 空行 = 块分隔符：把已积累的块收口（空行本身不归属任何块）
      if (curEnd >= 0) { blocks.push({ chars: curChars, endLine: curEnd }); curChars = 0; curEnd = -1; }
    } else {
      curChars += countEffectiveChars(line);
      curEnd = i;
    }
  }
  if (curEnd >= 0) blocks.push({ chars: curChars, endLine: curEnd });

  if (blocks.length <= 1) {
    // 整篇就一块（典型：正文几乎全是一张长表格）—— 块对齐没法切，
    // 退到**行边界**切：表格的每一行是独立的 `| a | b |`，按行切仍能保持合法结构。
    return cutByLines(lines, target, r, text);
  }

  // 累计到 >= target 的块，切到它结束。至少保留第一个块（否则标题都没了）。
  let acc = 0;
  let keepBlocks = 0;
  for (let i = 0; i < blocks.length; i += 1) {
    acc += blocks[i].chars;
    keepBlocks = i + 1;
    if (acc >= target) break;
  }

  // ⚠️ 块对齐的固有代价：若某个块极大（占全文大半），"切到该块结束"会远超目标占比。
  //     实测 `03_不规则动词.md`：4850 字的一张表独占 99%（全文仅 3 块）——
  //     按块切等于**整篇奉送**，那这个门控对这张表就是不存在的。
  //     先试**行边界**：成功就用它（表格按行切仍合法）；不成功再回落块对齐。
  if (keepBlocks >= blocks.length || blocks.slice(0, keepBlocks).reduce((s, b) => s + b.chars, 0) > target * 2) {
    const byLine = cutByLines(lines, target, r, text);
    if (byLine.truncated) return byLine;
  }
  if (keepBlocks >= blocks.length) return { markdown: text, truncated: false, ratio: 1 };

  // 切到第 keepBlocks 块的最后一行（含），原样保留这一段的换行/格式。
  const lastEnd = blocks[keepBlocks - 1].endLine;
  const head = lines.slice(0, lastEnd + 1).join('\n');
  return { markdown: head, truncated: true, ratio: r };
}

/**
 * 按**行边界**截断（块对齐失效时的兜底，典型场景：整篇就是一张长表格）。
 *
 * 规则：
 *   ① 只在**行首**切（不切在字符中间）；
 *   ② 若切点落在表格内，**往回退到"表头 + 分隔行"之后**再切 ——
 *      markdown 表格 `<表头行>` + `<|---|>` + `<数据行…>` ，只要前两行在，
 *      截断后的部分仍是**一张合法的表**（只是行数少）。这是关键：
 *      之前"不许切在表格里"的写法，遇到"整篇就是一张表"时会退成**整篇奉送**。
 *   ③ 至少保留第一行（标题）。
 *
 * @returns {{markdown:string, truncated:boolean, ratio:number}}
 */
function cutByLines(lines, target, r, fallbackText) {
  const isTableRow = (k) => k >= 0 && k < lines.length && /^\s*\|/.test(lines[k]);
  const isSeparator = (k) => k >= 0 && k < lines.length && /^\s*\|[\s:|-]+\|\s*$/.test(lines[k]);

  let acc = 0;
  let endIdx = -1;
  for (let i = 0; i < lines.length; i += 1) {
    const c = countEffectiveChars(lines[i]);
    if (acc + c > target && endIdx >= 0) break;
    acc += c;
    endIdx = i;
  }
  if (endIdx < 0) return { markdown: fallbackText, truncated: false, ratio: 1 };

  // ② 切点若在表格内：保证「表头行 + 分隔行」都在，否则退回表格开头之前
  //    （留半张没有分隔行的表，marked 会把它渲染成普通段落，比少给内容更糟）。
  if (isTableRow(endIdx)) {
    // 往上找这张表的起始行
    let start = endIdx;
    while (start - 1 >= 0 && isTableRow(start - 1)) start -= 1;
    const headerOk = start + 1 < lines.length && isSeparator(start + 1);
    // 表头+分隔行都齐 → 停在 endIdx 是合法的（只是行少）；不齐 → 退到表格前一行
    if (!headerOk) endIdx = start - 1;
  }

  if (endIdx < 0 || endIdx >= lines.length - 1) {
    return { markdown: fallbackText, truncated: false, ratio: 1 };
  }
  const head = lines.slice(0, endIdx + 1).join('\n');
  if (countEffectiveChars(head) >= countEffectiveChars(fallbackText)) {
    return { markdown: fallbackText, truncated: false, ratio: 1 };
  }
  return { markdown: head, truncated: true, ratio: r };
}

// ⚠️ 列表缓存必须带 TTL，不能永久有效。
// 原来它是无过期时间的：进程长期运行（线上 pm2 几个月不重启）时，
// 如果有人在服务器上直接改了文件名 / 移了文件（没走后台接口，clearCache 不会触发），
// 缓存里的 id 就还是旧的 —— 列表看着好好的，点进去必然「未找到该文档」。
// 代价是每 5 分钟重读一遍 md 抽简介（21 篇、几 MB），完全可接受。
const LIST_TTL_MS = 5 * 60 * 1000;
const cachedList = new Map(); // site|username -> { at, value }
const htmlCache = new Map();  // site:user:dir:id -> html（只缓存解析成功的正文）
const OLE_MAGIC = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const extractor = (function () { try { return new WordExtractor(); } catch (e) { return null; } })();

// 支持 Word 文件 (.docx, .doc)、Markdown 文件 (.md) 和 PDF 文件（在线预览）
const WORD_RE = /\.(docx|doc)$/i;
const MD_RE = /\.md$/i;
const PDF_RE = /\.pdf$/i;
const SUPPORTED_RE = /\.(docx|doc|md|pdf)$/i;

/**
 * 文件名 → 展示标题。
 *
 * 会剥掉「排序号前缀」，但要区分两类数字：
 *   · `00_预备知识.md`  → `预备知识`     —— 1~2 位数字是**排序号**，没有信息量
 *   · `2020_老题型.md`  → `2020_老题型`  —— 4 位数字是**年份，属于内容**，必须留着
 *     （一刀切剥掉开头所有数字会把 7 个真题全变成「老题型/新题型」，认不出是哪一年）
 * 所以这里只剥 1~2 位数字。
 *
 * 与课程内容（contentModel 的同名逻辑）行为不同 —— 那边剥的是「任意位数字 + 可选分隔符」，
 * 会把年份一起剥掉；拓展文档里存在带年份的文件名，所以不能照搬。
 */
function toTitle(name) {
  return String(name)
    .replace(/\.(docx|doc|md|pdf)$/i, '')
    .replace(/^\d{1,2}[-_]\s*/, '');
}

// 文档类型标签（MD / DOC / PDF）。
// 前端据此挑图标、并判断是否要走「下载 + 系统预览」而不是 rich-text ——
// 让前端自己按扩展名再猜一遍，迟早会和这里漂移。
function fileType(name) {
  if (PDF_RE.test(name)) return 'PDF';
  if (WORD_RE.test(name)) return 'DOC';
  if (MD_RE.test(name)) return 'MD';
  return '';
}

// 从 Markdown 正文提取一段简介，供卡片悬停提示。
// 策略：按文档从上到下的书写顺序，取最前面的一段说明内容——
//   · 若开篇先是正文段落（如"这份笔记收集了…"），直接用它；
//   · 若开篇先是引言块（如"适用：…"），取整段引言；
// 单趟扫描即可，避免把正文深处的句型示例（如 "> 我是一名 ____"）误当成简介。
function extractDescription(content, fileName) {
  const lines = String(content || '').split(/\r?\n/);
  let quote = [];   // 已收集的引言行（> 开头）
  let prose = null; // 首个可用的正文段落行
  for (const line of lines) {
    const t = line.trim();
    if (t.startsWith('>')) {
      if (prose) break; // 引言排在正文之后时以正文为准（可能是正文里的句型示例）
      quote.push(t.replace(/^>\s*/, '').replace(/[【】*`]/g, '').replace(/\s+/g, ' ').trim());
      continue;
    }
    if (!t) continue;                    // 空行
    if (/^```/.test(t)) continue;        // 代码围栏
    if (/^(---|===+|\*\*\*+)$/.test(t)) continue; // 分隔线
    if (/^目录[:：]/.test(t)) continue;  // 目录
    if (/^\|/.test(t)) continue;         // 表格行
    if (quote.length) break;             // 关于引言块的结束边界
    if (/^#{1,6}\s/.test(t)) continue;   // md 标题（跳过，继续找正文）
    if (/^[-*+]\s/.test(t)) continue;    // 列表项
    const clean = t
      .replace(/[【】*`]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    // 跳过过短/示例句/与文件名重复的行
    if (!clean || clean.length < 4) continue;
    if (/^(例句|示例|例)[:：]/.test(clean)) continue;
    if (clean === toTitle(fileName)) continue;
    prose = clean;
    break;
  }
  if (quote.length) return truncateCn(quote.join(' '), 60);
  if (prose) return truncateCn(prose, 60);
  return '';
}

// 中文友好截断（按字符数，保留末尾省略号）
function truncateCn(str, max) {
  if (str.length <= max) return str;
  return str.slice(0, max) + '…';
}

function isOle(buf) {
  return OLE_MAGIC.every((b, i) => buf[i] === b);
}

// 把纯文本按行拆成段落 HTML（用于 .doc 老格式，无排版信息）
function linesToHtml(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => '<p>' + escapeHtml(line) + '</p>')
    .join('\n');
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * 手机版覆盖探测：<extension-mp>/<分类目录>/<同名文件> 存在时改用它。
 * 结果挂到内部的 doc._mp（由下面的体积/简介填充循环消费），
 * 并对外暴露 doc.adapted 供客户端区分"这篇已为手机精简过"。
 */
async function markMpOverrides(docs, cat) {
  const mpDir = path.join(extensionMpRoot, cat.dir);
  for (const doc of docs) {
    doc.adapted = false;
    if (doc.mine) continue; // 私有资料（管理员上传的 Word/PDF）不参与覆盖
    const mpPath = path.join(mpDir, doc.file);
    try {
      await fs.access(mpPath);
      doc._mp = mpPath;
      doc.adapted = true;
    } catch (_) { /* 没有手机版 → 回落到电脑版 */ }
  }
}

// 列出某站点拓展知识文档（按分类返回 [{key,label,dir,docs:[...]}]）
// variant='mp' 时：列表仍以电脑版目录为准（避免"只适配了几篇就少文件"），
// 但被覆盖的那几篇改用手机版的体积/简介，并标 adapted: true。
// opts.freeCategoryKeys：按档位过滤返回的分类（非数组 = 不过滤）。缓存仍存全量，见上方说明。
async function list(site, username, variant, opts) {
  const siteKey = (ALLOWED_SITES.includes(String(site || '').trim()) ? site : 'grammar').toString().trim();
  const user = sanitizeUsername(username);
  const v = normalizeVariant(variant);
  const cacheKey = siteKey + '|' + user + '|' + v;
  const hit = cachedList.get(cacheKey);
  if (hit && Date.now() - hit.at < LIST_TTL_MS) {
    return filterByFreeCategories(hit.value, opts && opts.freeCategoryKeys);
  }
  const cats = getSiteCategories(siteKey);
  const result = [];
  for (const cat of cats) {
    const dir = path.join(extensionRoot, cat.dir);
    let entries = [];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch (e) {
      entries = [];
    }
    const docs = entries
      .filter((e) => e.isFile() && SUPPORTED_RE.test(e.name) && !/^README\.md$/i.test(e.name))
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN', { numeric: true }))
      .map((e) => ({
        id: e.name, // 文件名（含扩展名）作为唯一 id
        file: e.name,
        title: toTitle(e.name),
        description: '', // 简介在下方通过读取文件内容填充
        type: fileType(e.name), // MD / DOC / PDF —— 前端据此选图标、判断是否走预览器
        size: 0, // 字节数，下方填充；无简介的文档用它兜底展示（"PDF · 2.4 MB"）
        _dir: dir,
      }));
    // 手机版覆盖探测（仅 mp 请求路径；网站端 v 恒为 ''，不进这个分支）
    if (v === 'mp') await markMpOverrides(docs, cat);
    // 填充体积（全部文档）+ 简介（仅 Markdown，供卡片展示）。
    // 体积是"没有简介的文档"的兜底信息 —— docx / pdf 抽不出简介，
    // 卡片上只留标题会出现一片空洞，用 "PDF · 2.4 MB" 补上。
    for (const doc of docs) {
      // 手机版被覆盖时，体积/简介都取手机版那份（简介是给卡片看的，应反映手机端实际内容）
      const full = doc._mp || path.join(doc._dir || path.join(extensionRoot, cat.dir), doc.file);
      try {
        const st = await fs.stat(full);
        doc.size = st.size || 0;
      } catch (_) {
        doc.size = 0;
      }
      // ⚠️ 内部字段必须在 continue 之前清掉。
      //    原实现把 delete doc._dir 放在下面的 MD 分支之后 —— 于是 Word/PDF 文档
      //    会把**服务器绝对路径** `_dir` 一路带到接口响应里。
      delete doc._dir;
      delete doc._mp;
      if (!MD_RE.test(doc.file)) continue;
      try {
        const content = await fs.readFile(full, 'utf8');
        doc.description = extractDescription(content, doc.file);
      } catch (_) {
        doc.description = '';
      }
    }
    result.push({
      key: cat.key,
      label: cat.label,
      dir: cat.dir,
      // 分类顶端提示（可空）。前端拿它渲染"新手怎么学"的面板；没有就不渲染，不影响其他分类。
      guide: cat.guide || null,
      docs,
    });
  }
  cachedList.set(cacheKey, { at: Date.now(), value: result });
  return filterByFreeCategories(result, opts && opts.freeCategoryKeys);
}

// 将单个文档转换为 HTML（在某站点分类目录中自动定位）
// opts.freeCategoryKeys：按档位限制可直取的分类（非数组 = 不限；旧机制，仍兼容）
// opts.previewRatio：按字符占比试读（<1 = 只给前 N% + 底部提示；>=1 或非数值 = 全文）
async function getHtml(id, site, username, variant, opts) {
  const siteKey = (ALLOWED_SITES.includes(String(site || '').trim()) ? site : 'grammar').toString().trim();
  const user = sanitizeUsername(username);
  const v = normalizeVariant(variant);
  // 增强路径穿越防护
  const safeId = path.basename(String(id));
  if (!safeId || safeId.includes('..') || /[\\/]/.test(id)) {
    throw new Error('非法路径');
  }
  const found = await resolveDoc(siteKey, safeId, user, v);
  const cacheKey = siteKey + ':' + user + ':' + (found ? found.dir : '') + ':' + safeId + ':' + v;
  if (htmlCache.has(cacheKey)) return htmlCache.get(cacheKey);
  let html;
  if (!found) {
    // ⚠️「未找到」绝不写进缓存。
    // 原来这里会 htmlCache.set —— 于是**一次找不到就被永久记住**：
    // 只要进程不重启、后台也没改动过文档（clearCache 只在增删改分类/文档时触发），
    // 用户就永远看到这句红字，哪怕文件其实一直都在。
    return '<p class="text-danger">未找到该文档，可能已被移动或删除，请刷新列表。</p>';
  }
  // VIP 分档（旧机制）：只藏分类 Tab 是拦不住的（直接拼 id 调本接口就能取正文），所以这里必须再判一次。
  // ⛔ 拦截分支**直接 return、不写 htmlCache** —— 否则会把"专享提示"缓存给 VIP 用户。
  if (!isCategoryAllowed(siteKey, found.dir, opts && opts.freeCategoryKeys)) {
    return '<p class="text-danger">该内容为 VIP 专享，开通后即可查看。</p>';
  }
  const filePath = found.filePath;
  // 试读档位（新机制）：<1 时只渲染前 N%。**截断的正文不写 htmlCache** —— 否则会把
  // "半篇"缓存给 VIP 用户（cacheKey 里不含档位，与 freeCategoryKeys 同一个坑）。
  const previewRatio = opts && Number(opts.previewRatio);
  const restricted = Number.isFinite(previewRatio) && previewRatio > 0 && previewRatio < 1;
  try {
    // 根据扩展名选择解析方式
    if (MD_RE.test(safeId)) {
      // Markdown 文件：用 marked 渲染（普通档先按占比截断源码，再渲染）
      let content = await fs.readFile(filePath, 'utf8');
      if (restricted) {
        const cut = truncateMarkdown(content, previewRatio);
        if (cut.truncated) content = cut.markdown;
      }
      html = DOMPurify.sanitize(marked.parse(content), SANITIZE_OPTS);
    } else if (WORD_RE.test(safeId)) {
      const buf = await fs.readFile(filePath);
      if (isOle(buf)) {
        // 老版 .doc（OLE 复合文档）
        if (!extractor) throw new Error('word-extractor 不可用');
        const doc = await extractor.extract(filePath);
        html = linesToHtml(doc.getBody());
      } else {
        // 新版 .docx（zip）
        const result = await mammoth.convertToHtml({ buffer: buf });
        html = DOMPurify.sanitize(result.value || '', SANITIZE_OPTS);
      }
    } else {
      throw new Error('不支持的文件格式');
    }
  } catch (err) {
    html = '<p class="text-danger">无法解析该文档：' + escapeHtml(err.message) + '</p>';
  }
  // ⛔ 试读档位的正文不写缓存（cacheKey 无档位，会串给 VIP）；正常全文才缓存。
  if (!restricted) htmlCache.set(cacheKey, html);
  return html;
}

// 清除缓存（按站点前缀清所有用户的缓存）
function clearCache(site) {
  if (site && ALLOWED_SITES.includes(String(site).trim())) {
    const s = String(site).trim();
    for (const key of [...cachedList.keys()]) {
      if (key.startsWith(s + '|')) cachedList.delete(key);
    }
    for (const key of [...htmlCache.keys()]) {
      if (key.startsWith(s + ':')) htmlCache.delete(key);
    }
  } else {
    cachedList.clear();
    htmlCache.clear();
  }
}

// 用户名净化：防路径注入（非法字符直接判无效，返回空串）
function sanitizeUsername(u) {
  const s = String(u || '').trim();
  if (!s || s.includes('..') || /[\\/:*?"<>|\x00-\x1f]/.test(s)) return '';
  return s;
}

// 在某站点所有分类目录中定位同名文件，返回 {dir, filePath} 或 null。
//
// variant='mp' 时**先扫 extension-mp**：命中同名文件即用手机版那份，未命中自然回落到电脑版。
//   · 跳过 dir 以 '..' 开头的分类 —— 那类目录在 extension 之外，没有"手机版"这个概念，
//     硬拼 path.join 会绕回同一个目录、白跑一次 IO。
//     现在没有分类走 `..` 了，这个守卫保留着以防将来再出现。
async function resolveDoc(siteKey, safeId, username, variant) {
  const v = normalizeVariant(variant);
  const cats = getSiteCategories(siteKey);
  if (v === 'mp') {
    for (const cat of cats) {
      if (String(cat.dir || '').startsWith('..')) continue;
      const dir = path.join(extensionMpRoot, cat.dir);
      const filePath = path.join(dir, safeId);
      try {
        await fs.access(filePath);
        return { dir, filePath, variant: 'mp' };
      } catch (_) { /* 这个分类下没有手机版，继续 */ }
    }
  }
  for (const cat of cats) {
    const dir = path.join(extensionRoot, cat.dir);
    const filePath = path.join(dir, safeId);
    try {
      await fs.access(filePath);
      return { dir, filePath, variant: '' };
    } catch (_) {
      /* 当前分类没有则找下一个 */
    }
  }
  return null;
}

module.exports = {
  list, listAll, getHtml, resolveDoc,
  extensionRoot, extensionMpRoot, getSiteDir, getSiteCategories, getCategoryDir,
  createCategory, renameCategory, deleteCategory, moveDoc,
  renameDoc, readDocContent, updateDocContent,
  ALLOWED_SITES, clearCache,
  // VIP 分档（导出供路由/自检使用）
  filterByFreeCategories, categoryKeyOfDir, isCategoryAllowed,
  // 试读截断（导出供自检使用）
  truncateMarkdown, countEffectiveChars,
};
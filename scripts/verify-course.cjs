#!/usr/bin/env node
/**
 * 课程学习的结构回归门（2026-10-06 起）
 *
 * 课程学习与拓展知识用的是**两套渲染器**，各有各的坑，这个门盯课程这一套：
 *  1. 每章必须有 _meta.md，且带 front-matter `chapterOrder`(数字) + `chapterTitle`；
 *  2. 每节必须有 front-matter `order`(数字)，否则会退化成按文件名排 —— 不报错、顺序却乱；
 *  3. 每节开头必须是「**一句话说人话**」+「**什么时候用**」两段（课程统一写法）；
 *  4. `:::quiz` 块**开合必须配对**，且每题有 Q / ≥2 个选项 / ANS / WHY，
 *     而且 **ANS 指定的字母必须是真实存在的选项** —— 缺一样，前端渲染出来就是坏题；
 *  5. 正文不许出现 U+FFFD 乱码。
 *
 * ⚠️ 第 3 条对**既有语法章节**只算「提示」不算错误：语法课里有些是索引/导航页，
 *    本来就不是按课程模板写的（例如 导读/易混易错总索引）。指定章节名跑时才算严格。
 *
 * ⚠️ `:::quiz` 与 `==高亮==` **只有课程学习（contentModel）认**。
 *    拓展知识（extensionModel）是裸 marked，写了会原样显示成 `:::quiz` / `==文字==`。
 *    这个脚本只能验 knowledge/grammar，别拿去验 knowledge/extension。
 *
 * 用法：
 *   node scripts/verify-course.cjs                       # 全部章节，模板缺失只提示
 *   node scripts/verify-course.cjs 翻译起步 翻译补全 翻译写对 翻译写好 翻译实战   # 只查这几章（严格）
 */
const fs = require('node:fs');
const path = require('node:path');
const matter = require('gray-matter');

const ROOT = path.join(__dirname, '..');
const SITE_DIR = 'grammar';
const root = path.join(ROOT, 'knowledge', SITE_DIR);

// 章节未写 `module:` 时归属的模块。必须与 models/contentModel.js 的 DEFAULT_MODULE 一致。
const DEFAULT_MODULE = '语法';

// 位置参数 = 章节目录名白名单；一旦指定，模板缺失算错误（严格模式）
const WANT = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const STRICT = WANT.length > 0;

if (!fs.existsSync(root)) { console.error('目录不存在：' + root); process.exit(2); }

const problems = [];
const notes = [];
let docs = 0;
let quizzes = 0;

let chapters = fs.readdirSync(root, { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => e.name);
if (STRICT) {
  const missing = WANT.filter((w) => !chapters.includes(w));
  if (missing.length) { console.error('章节目录不存在：' + missing.join('、')); process.exit(2); }
  chapters = WANT;
}

// 章按 chapterOrder 排序后再检查，方便肉眼对照页面上的顺序
const metaList = chapters.map((name) => {
  const p = path.join(root, name, '_meta.md');
  if (!fs.existsSync(p)) { problems.push(`${name}/ 缺 _meta.md（这一章会排到最后）`); return { name, order: Number.MAX_SAFE_INTEGER, title: name, mod: DEFAULT_MODULE }; }
  const fm = matter(fs.readFileSync(p, 'utf8')).data || {};
  if (typeof fm.chapterOrder !== 'number') problems.push(`${name}/_meta.md 缺 chapterOrder`);
  if (!fm.chapterTitle) problems.push(`${name}/_meta.md 缺 chapterTitle`);
  return {
    name,
    order: typeof fm.chapterOrder === 'number' ? fm.chapterOrder : Number.MAX_SAFE_INTEGER,
    title: fm.chapterTitle || name,
    // 与 models/contentModel.js 的 DEFAULT_MODULE 一致：不写 module 就归入默认模块
    mod: fm.module ? String(fm.module) : DEFAULT_MODULE,
  };
});
metaList.sort((a, b) => a.order - b.order);

// 章号重复检查（重复会让顺序不确定）
const seen = new Map();
for (const ch of metaList) {
  if (seen.has(ch.order)) problems.push(`chapterOrder ${ch.order} 重复：${seen.get(ch.order)} 与 ${ch.name}`);
  else seen.set(ch.order, ch.name);
}

// ---- 模块（module）检查 ----
// 课程按「模块」分组：grammar 站点的「课程学习」= 语法，「翻译课程」= 翻译。
// 章节的归属来自 _meta.md 的 `module:`，不写就归入 DEFAULT_MODULE（见文件顶部）。
// ⚠️ 危险场景：新建了 `knowledge/grammar/翻译写作/` 这种章却忘了写 `module: 翻译`
//    → 它会静默出现在「课程学习」里（变成第 10 章），用户看到两个模块混在一起。
//    下面这条就是抓这个的。
const extraModules = [...new Set(metaList.map((c) => c.mod).filter((m) => m && m !== DEFAULT_MODULE))];
for (const ch of metaList) {
  const looksLike = extraModules.find((m) => ch.title.includes(m) || ch.name.includes(m));
  if (looksLike && ch.mod !== looksLike) {
    problems.push(
      `${ch.name}/ 看起来属于「${looksLike}」模块（标题/目录含该词），`
      + `但 _meta.md 没写 \`module: ${looksLike}\` → 它会落进「${ch.mod}」模块里`
    );
  }
}

const defer = (msg) => { (STRICT ? problems : notes).push(STRICT ? msg : '提示 · ' + msg); };

for (const ch of metaList) {
  notes.push(`第 ${ch.order} 章  ${ch.title}   (${ch.name}/)  〔模块：${ch.mod}〕`);
  const dir = path.join(root, ch.name);
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.md') && f !== '_meta.md');

  const withOrder = files.map((f) => {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    const fm = matter(src).data || {};
    return { f, order: typeof fm.order === 'number' ? fm.order : null, src };
  });
  withOrder.sort((a, b) => (a.order === null ? 1e9 : a.order) - (b.order === null ? 1e9 : b.order));

  for (const it of withOrder) {
    docs++;
    const tag = `${ch.name}/${it.f}`;
    if (it.order === null) problems.push(`${tag} 缺 front-matter order（会按文件名排）`);
    if (/\uFFFD/.test(it.src)) problems.push(`${tag} 含 U+FFFD 乱码`);

    const body = matter(it.src).content;
    if (!/^#\s/m.test(body)) defer(`${tag} 缺 H1 标题`);
    if (!/一句话说人话/.test(body)) defer(`${tag} 缺「一句话说人话」`);
    if (!/什么时候用/.test(body)) defer(`${tag} 缺「什么时候用」`);

    const re = /^:::quiz[ \t]*\n([\s\S]*?)\n:::[ \t]*(?=\n|$)/gm;
    let m; let n = 0;
    while ((m = re.exec(body)) !== null) {
      n++;
      const t = m[1];
      if (!/^Q:[ \t]+\S/m.test(t)) problems.push(`${tag} 第 ${n} 题缺 Q`);
      if ((t.match(/^[A-F]:[ \t]/gm) || []).length < 2) problems.push(`${tag} 第 ${n} 题选项少于 2 个`);
      if (!/^WHY:/m.test(t)) problems.push(`${tag} 第 ${n} 题缺 WHY（答完就没有解析）`);
      const ans = (t.match(/^ANS:[ \t]*([A-F])/m) || [])[1];
      if (!ans) problems.push(`${tag} 第 ${n} 题缺 ANS`);
      else if (!new RegExp('^' + ans + ':[ \\t]', 'm').test(t)) problems.push(`${tag} 第 ${n} 题 ANS=${ans}，但没有 ${ans} 这个选项`);
    }
    quizzes += n;

    const open = (body.match(/^:::quiz/gm) || []).length;
    const close = (body.match(/^:::[ \t]*$/gm) || []).length;
    if (open !== close) problems.push(`${tag} :::quiz 开合不配（开 ${open} / 闭 ${close}）`);
    if (open !== n) problems.push(`${tag} 解析到 ${n} 题但开了 ${open} 个块 —— 多半中间夹了没闭合的块`);

    notes.push(`    ${it.f}  →  ${n} 道交互题`);
  }
}

console.log(`— knowledge/${SITE_DIR} 课程结构${STRICT ? '（严格：' + WANT.join(' / ') + '）' : ''} —`);
notes.forEach((x) => console.log(x));
console.log('');
if (problems.length) {
  console.log('❌ 发现 ' + problems.length + ' 个问题：');
  problems.forEach((p) => console.log('  · ' + p));
  process.exit(1);
}
console.log(`✅ ${metaList.length} 章 ${docs} 节 / ${quizzes} 道交互题，结构全部正常`);
